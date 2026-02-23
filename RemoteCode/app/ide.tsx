import React, { useState, useEffect, useRef } from 'react';
import { StyleSheet, Text, View, TextInput, TouchableOpacity, ScrollView, SafeAreaView, Modal, StatusBar, Alert, ActivityIndicator, Platform } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter, useLocalSearchParams } from 'expo-router';

// Import the component we just made
import FileTreeItem, { FileNode } from '../components/FileTreeItem';

export default function IDEScreen() {
  const router = useRouter();
  const params = useLocalSearchParams();

  // If an IP was passed, use it. Otherwise default to placeholder.
  const initialIp = typeof params.ip === 'string' ? params.ip : '192.168.1.XX';

  const [serverIp, setServerIp] = useState(initialIp); 
  const BASE_URL = `http://${serverIp}:8000`;
  const WS_URL = `ws://${serverIp}:8000/execute`;

  // State
  const [fileTree, setFileTree] = useState<FileNode[]>([]);
  const [activeFile, setActiveFile] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [logs, setLogs] = useState<string[]>(['> Not connected.']);
  const [isExplorerOpen, setExplorerOpen] = useState(false);
  const [consoleOpen, setConsoleOpen] = useState(true);
  const [loading, setLoading] = useState(false);
  
  // Creation Modal State
  const [createModalVisible, setCreateModalVisible] = useState(false);
  const [newItemName, setNewItemName] = useState("");
  const [newItemType, setNewItemType] = useState<'file' | 'folder'>('file');
  const [targetPath, setTargetPath] = useState(""); 

  const ws = useRef<WebSocket | null>(null);

  // --- 1. FETCH FILES ---
  useEffect(() => { fetchFiles(); }, []);

  const fetchFiles = async () => {
    try {
      const res = await fetch(`${BASE_URL}/files`);
      const data = await res.json();
      if (Array.isArray(data)) setFileTree(data);
    } catch (err) {
      setLogs(l => [...l, `> Network Error: ${err}`]);
    }
  };

  // --- 2. FILE OPERATIONS ---
  const openFile = async (path: string) => {
    try {
      setLoading(true);
      const res = await fetch(`${BASE_URL}/files/${path}`);
      if (!res.ok) throw new Error('Failed');
      const data = await res.json();
      setActiveFile(path);
      setCode(data.content);
      setExplorerOpen(false);
    } catch (err) { Alert.alert("Error", "Could not open file."); } 
    finally { setLoading(false); }
  };

  const saveFile = async () => {
    if (!activeFile) return;
    try {
      await fetch(`${BASE_URL}/save`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ filename: activeFile, content: code })
      });
      return true;
    } catch (err) {
      setLogs(l => [...l, `> Save failed: ${err}`]);
      return false;
    }
  };

  const deleteItem = async (path: string) => {
    Alert.alert("Confirm Delete", `Delete ${path}?`, [
        { text: "Cancel", style: "cancel" },
        { text: "Delete", style: "destructive", onPress: async () => {
            try {
                const res = await fetch(`${BASE_URL}/delete`, {
                    method: 'DELETE',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ path })
                });
                if (res.ok) {
                    if (activeFile === path) { setActiveFile(null); setCode(""); }
                    fetchFiles();
                }
            } catch (e) { Alert.alert("Error", "Delete failed"); }
        }}
    ]);
  };

  const createItem = async () => {
    if (!newItemName.trim()) return;
    const fullPath = targetPath ? `${targetPath}/${newItemName}` : newItemName;

    try {
      const res = await fetch(`${BASE_URL}/create`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path: fullPath, type: newItemType })
      });

      if (!res.ok) {
        const err = await res.json();
        Alert.alert("Error", err.detail || "Failed");
        return;
      }
      setCreateModalVisible(false);
      setNewItemName("");
      fetchFiles(); 
      if (newItemType === 'file') setTimeout(() => openFile(fullPath), 500);
    } catch (err) { Alert.alert("Error", "Network error"); }
  };

  // --- 3. RUN SCRIPT ---
  const runScript = async () => {
    if (!activeFile) return;
    setLogs(['> Saving...']);
    if (!(await saveFile())) return;

    setLogs(l => [...l, `> Executing ${activeFile}...`]);
    if (ws.current) ws.current.close();
    ws.current = new WebSocket(WS_URL);

    ws.current.onopen = () => ws.current?.send(JSON.stringify({ action: 'run', filename: activeFile }));
    ws.current.onmessage = (e) => setLogs(prev => [...prev, e.data]);
    ws.current.onerror = (e: any) => setLogs(prev => [...prev, `> Error: ${e.message}`]);
  };

  const promptCreate = (type: 'file' | 'folder', path: string = "") => {
    setNewItemType(type);
    setTargetPath(path); 
    setCreateModalVisible(true);
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="light-content" />

      {/* HEADER */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => setExplorerOpen(true)} style={styles.iconBtn}>
          <Ionicons name="menu" size={24} color="#ccc" />
        </TouchableOpacity>
        <View style={styles.titleContainer}>
            <Text style={styles.fileName}>{activeFile || "Select a file"}</Text>
            <TextInput style={styles.miniIpInput} value={serverIp} onChangeText={setServerIp} placeholder="IP" keyboardType="numeric" />
        </View>
        <TouchableOpacity style={styles.runBtn} onPress={runScript}>
          <Ionicons name="play" size={20} color="#fff" />
        </TouchableOpacity>
      </View>

      {/* EDITOR */}
      {loading ? (
        <View style={styles.center}><ActivityIndicator size="large" color="#0e639c" /></View>
      ) : (
        <TextInput
            style={styles.editor}
            multiline
            value={code}
            onChangeText={setCode}
            autoCapitalize="none"
            autoCorrect={false}
            textAlignVertical="top"
        />
      )}

      {/* CONSOLE */}
      <View style={[styles.consoleContainer, { height: consoleOpen ? 200 : 35 }]}>
        <TouchableOpacity style={styles.consoleHeader} onPress={() => setConsoleOpen(!consoleOpen)}>
            <Text style={styles.consoleTitle}>TERMINAL</Text>
            <Ionicons name={consoleOpen ? "chevron-down" : "chevron-up"} size={16} color="#ccc" />
        </TouchableOpacity>
        {consoleOpen && (
            <ScrollView style={styles.consoleBody} nestedScrollEnabled={true}>
                {logs.map((log, i) => <Text key={i} style={styles.logText}>{log}</Text>)}
            </ScrollView>
        )}
      </View>

      {/* FILE EXPLORER DRAWER */}
      <Modal animationType="fade" transparent={true} visible={isExplorerOpen} onRequestClose={() => setExplorerOpen(false)}>
        <View style={styles.modalOverlay}>
            <View style={styles.sidebar}>
                <View style={styles.sidebarHeader}>
                    <Text style={styles.sidebarTitle}>EXPLORER</Text>
                    <View style={styles.sidebarIcons}>
                        <TouchableOpacity onPress={() => promptCreate('file')} style={styles.headerIcon}>
                            <Ionicons name="add-circle-outline" size={18} color="#ccc" />
                        </TouchableOpacity>
                        <TouchableOpacity onPress={() => promptCreate('folder')} style={styles.headerIcon}>
                            <Ionicons name="folder-open-outline" size={18} color="#ccc" />
                        </TouchableOpacity>
                        <TouchableOpacity onPress={() => fetchFiles()} style={styles.headerIcon}>
                            <Ionicons name="refresh" size={16} color="#ccc" />
                        </TouchableOpacity>
                        <TouchableOpacity onPress={() => setExplorerOpen(false)}>
                            <Ionicons name="close" size={20} color="#ccc" />
                        </TouchableOpacity>
                    </View>
                </View>
                
                <ScrollView style={styles.fileList}>
                    <View style={styles.rootFolderItem}>
                        <Ionicons name="chevron-down" size={14} color="#ccc" />
                        <Text style={styles.rootFolderText}>mvp_env</Text>
                    </View>
                    
                    {/* Render Clean Recursive Tree */}
                    <View style={{ borderLeftWidth: 1, borderLeftColor: '#333', marginLeft: 10 }}>
                        {fileTree.map((node) => (
                            <FileTreeItem 
                                key={node.path} 
                                node={node} 
                                level={0} 
                                activeFile={activeFile}
                                onSelect={openFile}
                                onDelete={deleteItem}
                                onCreateInside={(path) => promptCreate('file', path)}
                            />
                        ))}
                    </View>
                </ScrollView>
            </View>
            <TouchableOpacity style={styles.overlayClick} onPress={() => setExplorerOpen(false)} />
        </View>
      </Modal>

      {/* CREATE MODAL */}
      <Modal transparent={true} visible={createModalVisible} animationType="fade" onRequestClose={() => setCreateModalVisible(false)}>
        <View style={styles.inputModalOverlay}>
            <View style={styles.inputModalContainer}>
                <Text style={styles.inputModalTitle}>
                    New {newItemType} {targetPath ? `in /${targetPath}` : '(in root)'}
                </Text>
                <TextInput 
                    style={styles.inputField}
                    value={newItemName}
                    onChangeText={setNewItemName}
                    placeholder="name (e.g. main.py)"
                    placeholderTextColor="#666"
                    autoFocus={true}
                    autoCapitalize="none"
                />
                <View style={styles.inputModalButtons}>
                    <TouchableOpacity style={styles.cancelBtn} onPress={() => setCreateModalVisible(false)}>
                        <Text style={styles.btnTextSmall}>Cancel</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={styles.createBtn} onPress={createItem}>
                        <Text style={styles.btnTextSmall}>Create</Text>
                    </TouchableOpacity>
                </View>
            </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#1e1e1e', paddingTop: Platform.OS === 'android' ? 30 : 0 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 10, borderBottomWidth: 1, borderBottomColor: '#333' },
  titleContainer: { alignItems: 'center' },
  fileName: { color: '#fff', fontWeight: 'bold', fontSize: 14 },
  miniIpInput: { color: '#666', fontSize: 10, minWidth: 80, textAlign: 'center' },
  iconBtn: { padding: 5 },
  runBtn: { backgroundColor: '#0e639c', padding: 8, borderRadius: 5 },
  editor: { flex: 1, color: '#d4d4d4', fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace', padding: 15, fontSize: 14, backgroundColor: '#1e1e1e' },
  consoleContainer: { borderTopWidth: 1, borderTopColor: '#333', backgroundColor: '#1e1e1e' },
  consoleHeader: { flexDirection: 'row', justifyContent: 'space-between', padding: 8, backgroundColor: '#252526', alignItems: 'center' },
  consoleTitle: { color: '#ccc', fontSize: 12, fontWeight: 'bold' },
  consoleBody: { flex: 1, backgroundColor: '#000', padding: 10 },
  logText: { color: '#0f0', fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace', fontSize: 12 },
  
  // Modal & Explorer
  modalOverlay: { flex: 1, flexDirection: 'row' },
  sidebar: { width: '85%', backgroundColor: '#252526', height: '100%', paddingTop: 40, paddingHorizontal: 10, shadowColor: "#000", shadowOffset: { width: 5, height: 0 }, shadowOpacity: 0.5, elevation: 10 },
  overlayClick: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)' },
  sidebarHeader: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 15, paddingHorizontal: 5, alignItems: 'center' },
  sidebarTitle: { color: '#bbb', fontWeight: 'bold', fontSize: 11 },
  sidebarIcons: { flexDirection: 'row', gap: 12 },
  headerIcon: { padding: 2 },
  fileList: { flex: 1 },
  rootFolderItem: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8, paddingHorizontal: 5, marginBottom: 5 },
  rootFolderText: { color: '#e1e1e1', fontWeight: 'bold', fontSize: 14, marginLeft: 6 },
  
  // Creation Modal
  inputModalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'center', alignItems: 'center' },
  inputModalContainer: { width: '80%', backgroundColor: '#252526', padding: 20, borderRadius: 10, borderWidth: 1, borderColor: '#333' },
  inputModalTitle: { color: '#fff', fontSize: 16, fontWeight: 'bold', marginBottom: 15 },
  inputField: { backgroundColor: '#3c3c3c', color: '#fff', padding: 10, borderRadius: 5, marginBottom: 20, borderColor: '#0e639c', borderWidth: 1 },
  inputModalButtons: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10 },
  cancelBtn: { padding: 10 },
  createBtn: { backgroundColor: '#0e639c', paddingVertical: 10, paddingHorizontal: 20, borderRadius: 5 },
  btnTextSmall: { color: '#fff', fontWeight: 'bold', fontSize: 12 },
});