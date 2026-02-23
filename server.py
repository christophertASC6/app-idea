import asyncio
import sys
import os
import venv
import shutil
from fastapi import FastAPI, WebSocket, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from typing import List, Optional

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

# --- PATH CONFIGURATION ---
BASE_DIR = os.path.abspath(os.getcwd())
PROJECT_DIR = os.path.join(BASE_DIR, "mvp_env")
VENV_DIR = os.path.join(PROJECT_DIR, "venv")

if not os.path.exists(PROJECT_DIR):
    os.makedirs(PROJECT_DIR)

if sys.platform == "win32":
    VENV_PYTHON = os.path.join(VENV_DIR, "Scripts", "python.exe")
    VENV_PIP = os.path.join(VENV_DIR, "Scripts", "pip.exe")
else:
    VENV_PYTHON = os.path.join(VENV_DIR, "bin", "python")
    VENV_PIP = os.path.join(VENV_DIR, "bin", "pip")

# --- DATA MODELS ---
class FileSaveRequest(BaseModel):
    filename: str # This is now a relative path (e.g. "src/main.py")
    content: str

class FileCreateRequest(BaseModel):
    path: str   # Relative path (e.g. "src" or "src/utils.py")
    type: str   # "file" or "folder"

class FileDeleteRequest(BaseModel):
    path: str

# --- HELPER: RECURSIVE FILE SCANNER ---
def get_file_tree(dir_path):
    tree = []
    try:
        # Sort so folders come before files
        entries = sorted(os.scandir(dir_path), key=lambda e: (not e.is_dir(), e.name.lower()))
        
        for entry in entries:
            # Skip virtual env and hidden files
            if entry.name == "venv" or entry.name.startswith(('.', '__')):
                continue
            
            node = {
                "name": entry.name,
                "path": os.path.relpath(entry.path, PROJECT_DIR), # Relative path for API
                "type": "folder" if entry.is_dir() else "file"
            }
            
            if entry.is_dir():
                node["children"] = get_file_tree(entry.path) # Recurse
            
            tree.append(node)
    except Exception as e:
        print(f"Error scanning {dir_path}: {e}")
    return tree

# --- HTTP API ---

@app.get("/files")
def list_files():
    """Returns a recursive tree of files."""
    return get_file_tree(PROJECT_DIR)

@app.get("/files/{file_path:path}")
def read_file(file_path: str):
    """Reads a file. 'file_path' captures slashes (e.g. src/main.py)."""
    safe_path = os.path.abspath(os.path.join(PROJECT_DIR, file_path))
    if not safe_path.startswith(PROJECT_DIR):
        raise HTTPException(status_code=403, detail="Access denied")
    
    if not os.path.exists(safe_path):
        raise HTTPException(status_code=404, detail="File not found")
        
    with open(safe_path, "r") as f:
        return {"content": f.read()}

@app.post("/save")
def save_file(request: FileSaveRequest):
    safe_path = os.path.abspath(os.path.join(PROJECT_DIR, request.filename))
    if not safe_path.startswith(PROJECT_DIR):
        raise HTTPException(status_code=403, detail="Access denied")

    with open(safe_path, "w") as f:
        f.write(request.content)
    
    return {"status": "saved", "path": request.filename}

@app.post("/create")
def create_item(request: FileCreateRequest):
    # Sanitize and build full path
    safe_path = os.path.abspath(os.path.join(PROJECT_DIR, request.path))
    if not safe_path.startswith(PROJECT_DIR):
        raise HTTPException(status_code=403, detail="Access denied")

    if os.path.exists(safe_path):
        raise HTTPException(status_code=400, detail="Item already exists")

    try:
        # Ensure parent directories exist (e.g. if creating 'a/b/c.py')
        parent_dir = os.path.dirname(safe_path)
        if not os.path.exists(parent_dir):
            os.makedirs(parent_dir, exist_ok=True)

        if request.type == "folder":
            os.makedirs(safe_path)
        else:
            with open(safe_path, "w") as f:
                f.write("") 
        
        return {"status": "created", "path": request.path}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.delete("/delete")
def delete_item(request: FileDeleteRequest):
    safe_path = os.path.abspath(os.path.join(PROJECT_DIR, request.path))
    if not safe_path.startswith(PROJECT_DIR):
        raise HTTPException(status_code=403, detail="Access denied")
        
    if not os.path.exists(safe_path):
        raise HTTPException(status_code=404, detail="Item not found")

    try:
        if os.path.isdir(safe_path):
            shutil.rmtree(safe_path) # Recursively delete folder
        else:
            os.remove(safe_path)
        return {"status": "deleted", "path": request.path}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

# --- WEBSOCKET ENGINE ---

async def stream_output(websocket, stream, prefix=""):
    while True:
        line = await stream.readline()
        if not line: break
        await websocket.send_text(prefix + line.decode())

@app.websocket("/execute")
async def websocket_endpoint(websocket: WebSocket):
    await websocket.accept()
    try:
        data = await websocket.receive_json()
        action = data.get("action")
        
        if not os.path.exists(VENV_PYTHON):
            await websocket.send_text("> [System] Creating virtual environment...\n")
            await asyncio.to_thread(venv.create, VENV_DIR, with_pip=True)
            await websocket.send_text("> [System] Ready.\n")

        if action == "install":
            requirements = data.get("payload", "")
            req_list = [r.strip() for r in requirements.split(',') if r.strip()]
            
            await websocket.send_text(f"> [System] Installing: {', '.join(req_list)}...\n")
            process = await asyncio.create_subprocess_exec(
                VENV_PIP, "install", *req_list,
                stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.PIPE
            )
            await asyncio.gather(stream_output(websocket, process.stdout, "[PIP] "), stream_output(websocket, process.stderr, "[ERR] "))
            await process.wait()
            await websocket.send_text(f"\n> [System] Install Done ({process.returncode})")

        elif action == "run":
            filename = data.get("filename", "main.py")
            await websocket.send_text(f"> [System] Executing {filename}...\n")

            # We pass the filename relative to PROJECT_DIR
            process = await asyncio.create_subprocess_exec(
                VENV_PYTHON, "-u", filename, 
                stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.PIPE,
                cwd=PROJECT_DIR
            )
            await asyncio.gather(stream_output(websocket, process.stdout, ""), stream_output(websocket, process.stderr, "Error: "))
            await process.wait()
            await websocket.send_text(f"\n> [System] Finished ({process.returncode})")

    except Exception as e:
        await websocket.send_text(f"Server Error: {str(e)}")
    finally:
        await websocket.close()

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)