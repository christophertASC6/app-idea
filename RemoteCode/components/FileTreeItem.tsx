import React, { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

// Define the shape of a File Node
export type FileNode = {
  name: string;
  path: string;
  type: 'file' | 'folder';
  children?: FileNode[];
};

type FileTreeItemProps = {
  node: FileNode;
  level: number;
  activeFile: string | null;
  onSelect: (path: string) => void;
  onDelete: (path: string) => void;
  onCreateInside: (path: string) => void;
};

export default function FileTreeItem({ 
    node, level, activeFile, onSelect, onDelete, onCreateInside 
}: FileTreeItemProps) {
    
    // Internal state to toggle folders open/closed
    const [isOpen, setIsOpen] = useState(false);
    const isFolder = node.type === 'folder';

    const handlePress = () => {
        if (isFolder) {
            setIsOpen(!isOpen);
        } else {
            onSelect(node.path);
        }
    };

    return (
        <View>
            <View style={[styles.fileRow, activeFile === node.path && styles.activeRow, { paddingLeft: level * 15 + 10 }]}>
                {/* File/Folder Name & Icon */}
                <TouchableOpacity style={styles.fileMainTouch} onPress={handlePress}>
                    <Ionicons 
                        name={isFolder ? (isOpen ? "folder-open" : "folder") : "logo-python"} 
                        size={16} 
                        color={isFolder ? "#dcb67a" : "#4fc1ff"} 
                    />
                    <Text style={[styles.fileText, activeFile === node.path && styles.activeText]}>
                        {node.name}
                    </Text>
                </TouchableOpacity>

                {/* Actions: Add (+) and Delete (Trash) */}
                <View style={styles.fileActions}>
                    {isFolder && (
                        <TouchableOpacity onPress={() => onCreateInside(node.path)} style={styles.actionIcon}>
                            <Ionicons name="add" size={16} color="#888" />
                        </TouchableOpacity>
                    )}
                    <TouchableOpacity onPress={() => onDelete(node.path)} style={styles.actionIcon}>
                        <Ionicons name="trash-outline" size={14} color="#d44" />
                    </TouchableOpacity>
                </View>
            </View>

            {/* RECURSION: Component calls itself if it has children */}
            {isFolder && isOpen && node.children && node.children.map((child) => (
                <FileTreeItem 
                    key={child.path} 
                    node={child} 
                    level={level + 1} 
                    activeFile={activeFile}
                    onSelect={onSelect}
                    onDelete={onDelete}
                    onCreateInside={onCreateInside}
                />
            ))}
        </View>
    );
}

const styles = StyleSheet.create({
  fileRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 6, paddingRight: 5, borderRadius: 3, marginBottom: 1 },
  activeRow: { backgroundColor: '#37373d' },
  fileMainTouch: { flex: 1, flexDirection: 'row', alignItems: 'center' },
  fileText: { color: '#ccc', marginLeft: 8, fontSize: 13 },
  activeText: { color: '#fff', fontWeight: 'bold' },
  fileActions: { flexDirection: 'row', gap: 10 },
  actionIcon: { padding: 2 },
});