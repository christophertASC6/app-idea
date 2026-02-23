import React, { useState, useEffect, useCallback } from 'react';
import { StyleSheet, Text, View, TouchableOpacity, ScrollView, SafeAreaView, Modal, TextInput, StatusBar, Image, Alert, Platform } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter, useFocusEffect } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';

// --- TYPES ---
type Computer = {
  id: string;
  name: string;
  ip: string;
  isOnline: boolean; // We will ping this to check status
};

export default function ComputersScreen() {
  const router = useRouter();
  
  // --- STATE ---
  const [computers, setComputers] = useState<Computer[]>([]);
  const [modalVisible, setModalVisible] = useState(false);
  
  // New Computer Form
  const [newName, setNewName] = useState('');
  const [newIp, setNewIp] = useState('');

  // --- 1. LOAD COMPUTERS ON START ---
  useFocusEffect(
    useCallback(() => {
      loadComputers();
    }, [])
  );

  const loadComputers = async () => {
    try {
      const stored = await AsyncStorage.getItem('saved_computers');
      if (stored) {
        const parsed: Computer[] = JSON.parse(stored);
        setComputers(parsed);
        checkOnlineStatus(parsed); // Trigger a ping check
      } else {
        // Default example if list is empty
        const defaults = [{ id: '1', name: 'Example', ip: '192.168.1.50', isOnline: false }];
        setComputers(defaults);
      }
    } catch (e) {
      console.log('Failed to load computers');
    }
  };

  // --- 2. CHECK STATUS (PING) ---
  const checkOnlineStatus = async (list: Computer[]) => {
    const updated = await Promise.all(list.map(async (comp) => {
      try {
        // Try to fetch the file list with a short timeout as a "ping"
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 2000); // 2 second timeout
        
        const res = await fetch(`http://${comp.ip}:8000/files`, { 
            method: 'GET',
            signal: controller.signal
        });
        clearTimeout(timeoutId);
        
        return { ...comp, isOnline: res.ok };
      } catch (err) {
        return { ...comp, isOnline: false };
      }
    }));
    setComputers(updated);
  };

  // --- 3. ADD COMPUTER ---
  const addComputer = async () => {
    if (!newName || !newIp) return;
    
    const newComp: Computer = {
      id: Date.now().toString(),
      name: newName,
      ip: newIp,
      isOnline: false
    };

    const newList = [...computers, newComp];
    setComputers(newList);
    await AsyncStorage.setItem('saved_computers', JSON.stringify(newList));
    
    setModalVisible(false);
    setNewName('');
    setNewIp('');
    checkOnlineStatus(newList);
  };

  // --- 4. DELETE COMPUTER ---
  const deleteComputer = (id: string) => {
    Alert.alert("Remove Computer", "Are you sure?", [
        { text: "Cancel" },
        { text: "Remove", style: 'destructive', onPress: async () => {
            const newList = computers.filter(c => c.id !== id);
            setComputers(newList);
            await AsyncStorage.setItem('saved_computers', JSON.stringify(newList));
        }}
    ]);
  };

  // --- 5. CONNECT ---
  const handleConnect = (ip: string) => {
    // Navigate to IDE and pass the IP as a parameter
    router.push({ pathname: "/ide", params: { ip } });
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="light-content" />
      
      {/* SIDEBAR MOCK (Visual only for now) */}
      <View style={styles.layout}>
        <View style={styles.sidebar}>
            <View style={[styles.sidebarIcon, styles.activeIcon]}>
                <Ionicons name="desktop-outline" size={24} color="#fff" />
            </View>
            <View style={styles.sidebarIcon}>
                <Ionicons name="game-controller-outline" size={24} color="#666" />
            </View>
            <View style={styles.sidebarIcon}>
                <Ionicons name="settings-outline" size={24} color="#666" />
            </View>
            <View style={[styles.sidebarIcon, { marginTop: 'auto' }]}>
                <Ionicons name="log-out-outline" size={24} color="#d44" />
            </View>
        </View>

        {/* MAIN CONTENT */}
        <View style={styles.main}>
            <View style={styles.header}>
                <View>
                    <Text style={styles.headerTitle}>Computers</Text>
                    <Text style={styles.headerSubtitle}>Connect to your development machines.</Text>
                </View>
                <TouchableOpacity onPress={() => checkOnlineStatus(computers)}>
                    <Text style={styles.reloadText}>Reload</Text>
                </TouchableOpacity>
            </View>

            <ScrollView contentContainerStyle={styles.grid}>
                {/* ADD NEW CARD */}
                <TouchableOpacity style={[styles.card, styles.addCard]} onPress={() => setModalVisible(true)}>
                    <View style={styles.circleIcon}>
                        <Ionicons name="add" size={40} color="#0e639c" />
                    </View>
                    <Text style={styles.cardTitle}>Add Computer</Text>
                </TouchableOpacity>

                {/* COMPUTER CARDS */}
                {computers.map((comp) => (
                    <View key={comp.id} style={styles.card}>
                        <View style={styles.cardHeader}>
                            <View style={[styles.statusDot, { backgroundColor: comp.isOnline ? '#0f0' : '#444' }]} />
                            <TouchableOpacity onPress={() => deleteComputer(comp.id)}>
                                <Ionicons name="ellipsis-horizontal" size={20} color="#666" />
                            </TouchableOpacity>
                        </View>
                        
                        <View style={styles.monitorIcon}>
                            <Ionicons name="hardware-chip-outline" size={60} color={comp.isOnline ? "#ccc" : "#444"} />
                            {/* Simple Pixel Art Representation */}
                            <Ionicons name="desktop-outline" size={40} color={comp.isOnline ? "#fff" : "#555"} style={{ position: 'absolute', top: 30 }} />
                        </View>

                        <Text style={styles.cardTitle}>{comp.name}</Text>
                        <Text style={styles.cardIp}>{comp.ip}</Text>

                        <TouchableOpacity 
                            style={[styles.connectBtn, { opacity: comp.isOnline ? 1 : 0.5 }]} 
                            onPress={() => handleConnect(comp.ip)}
                        >
                            <Text style={styles.connectText}>Connect</Text>
                        </TouchableOpacity>
                    </View>
                ))}
            </ScrollView>
        </View>
      </View>

      {/* ADD COMPUTER MODAL */}
      <Modal visible={modalVisible} transparent animationType="fade" onRequestClose={() => setModalVisible(false)}>
        <View style={styles.modalOverlay}>
            <View style={styles.modalContent}>
                <Text style={styles.modalTitle}>Add New Connection</Text>
                
                <TextInput 
                    style={styles.input} 
                    placeholder="Name (e.g. Gaming PC)" 
                    placeholderTextColor="#666"
                    value={newName}
                    onChangeText={setNewName}
                />
                
                <TextInput 
                    style={styles.input} 
                    placeholder="IP Address (e.g. 192.168.1.5)" 
                    placeholderTextColor="#666" 
                    keyboardType="numeric"
                    value={newIp}
                    onChangeText={setNewIp}
                />

                <View style={styles.modalButtons}>
                    <TouchableOpacity onPress={() => setModalVisible(false)} style={styles.cancelBtn}>
                        <Text style={styles.btnText}>Cancel</Text>
                    </TouchableOpacity>
                    <TouchableOpacity onPress={addComputer} style={styles.saveBtn}>
                        <Text style={styles.btnText}>Save</Text>
                    </TouchableOpacity>
                </View>
            </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#101010', paddingTop: Platform.OS === 'android' ? 30 : 0 },
  layout: { flex: 1, flexDirection: 'row' },
  
  // Sidebar (Parsec Style)
  sidebar: { width: 60, backgroundColor: '#181818', alignItems: 'center', paddingVertical: 20 },
  sidebarIcon: { marginBottom: 30, padding: 10 },
  activeIcon: { backgroundColor: '#333', borderRadius: 10 },

  // Main Content
  main: { flex: 1, padding: 20 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 30 },
  headerTitle: { color: '#fff', fontSize: 32, fontWeight: '300' },
  headerSubtitle: { color: '#888', fontSize: 14, marginTop: 5 },
  reloadText: { color: '#0e639c', fontWeight: 'bold' },

  // Grid
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 15 },
  
  // Cards
  card: { width: '47%', backgroundColor: '#1e1e1e', borderRadius: 8, padding: 15, alignItems: 'center', borderWidth: 1, borderColor: '#333', marginBottom: 10 },
  addCard: { justifyContent: 'center', borderStyle: 'dashed', borderColor: '#444' },
  
  cardHeader: { width: '100%', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  statusDot: { width: 8, height: 8, borderRadius: 4 },
  
  monitorIcon: { height: 80, justifyContent: 'center', alignItems: 'center', marginBottom: 10 },
  
  cardTitle: { color: '#fff', fontWeight: 'bold', fontSize: 14, marginBottom: 2 },
  cardIp: { color: '#666', fontSize: 10, marginBottom: 15, fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace' },
  
  connectBtn: { width: '100%', backgroundColor: '#252526', padding: 10, borderRadius: 4, alignItems: 'center', borderWidth: 1, borderColor: '#444' },
  connectText: { color: '#fff', fontSize: 12, fontWeight: 'bold' },

  circleIcon: { width: 60, height: 60, borderRadius: 30, backgroundColor: '#181818', justifyContent: 'center', alignItems: 'center', marginBottom: 10 },

  // Modal
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.8)', justifyContent: 'center', alignItems: 'center' },
  modalContent: { width: '80%', backgroundColor: '#252526', padding: 20, borderRadius: 10 },
  modalTitle: { color: '#fff', fontSize: 18, fontWeight: 'bold', marginBottom: 20 },
  input: { backgroundColor: '#1e1e1e', color: '#fff', padding: 12, borderRadius: 5, marginBottom: 15, borderWidth: 1, borderColor: '#333' },
  modalButtons: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10 },
  cancelBtn: { padding: 10 },
  saveBtn: { backgroundColor: '#0e639c', paddingVertical: 10, paddingHorizontal: 20, borderRadius: 5 },
  btnText: { color: '#fff', fontWeight: 'bold' },
});

// import React, { useState, useRef } from 'react';
// import { StyleSheet, Text, View, TextInput, TouchableOpacity, ScrollView, SafeAreaView, Keyboard, Platform } from 'react-native';
// import { Link } from 'expo-router';

// export default function App() {
//   const [serverIp, setServerIp] = useState<string>('192.168.1.XX'); 
//   const [requirements, setRequirements] = useState<string>('pandas, numpy');
//   const [code, setCode] = useState<string>('import pandas as pd\nimport numpy as np\n\nprint("Hello from Venv!")\ndf = pd.DataFrame(np.random.randint(0,100,size=(5, 4)), columns=list("ABCD"))\nprint(df)');
  
//   const [logs, setLogs] = useState<string[]>([]);
//   const [status, setStatus] = useState<string>('Disconnected');
//   const ws = useRef<WebSocket | null>(null);

//   // Helper to open socket and send a specific action
//   const sendCommand = (action: 'install' | 'run', payload: string) => {
//     Keyboard.dismiss();
//     setLogs([]);
//     setStatus(`Connecting to ${action}...`);

//     if (ws.current) ws.current.close();

//     const socketUrl = `ws://${serverIp}:8000/execute`;
//     ws.current = new WebSocket(socketUrl);

//     ws.current.onopen = () => {
//       setStatus('Connected');
//       // Send structured JSON command
//       const message = JSON.stringify({
//         action: action,
//         payload: payload
//       });
//       ws.current?.send(message);
//     };

//     ws.current.onmessage = (e: MessageEvent) => {
//       setLogs((prevLogs) => [...prevLogs, e.data]);
//     };

//     ws.current.onerror = (e: Event) => {
//       setStatus('Error');
//       setLogs((prev) => [...prev, `Connection Error`]);
//     };

//     ws.current.onclose = () => {
//       setStatus('Disconnected');
//     };
//   };

//   return (
//     <SafeAreaView style={styles.container}>
//       <View style={styles.header}>
//         <Text style={styles.title}>Remote Python Environment</Text>
//           <Link href="/ide" asChild>
//             <TouchableOpacity style={{ backgroundColor: '#2d2d2d', padding: 10, borderRadius: 5, marginBottom: 10, alignItems: 'center' }}>
//               <Text style={{ color: '#4fc1ff', fontWeight: 'bold' }}>Open Full IDE UI ➔</Text>
//             </TouchableOpacity>
//           </Link>
//         <TextInput 
//             style={styles.ipInput}
//             value={serverIp}
//             onChangeText={setServerIp}
//             placeholder="Host IP (e.g. 192.168.1.5)"
//             placeholderTextColor="#666"
//             keyboardType="numeric"
//         />
//       </View>

//       {/* REQUIREMENTS SECTION */}
//       <View style={styles.section}>
//         <Text style={styles.label}>Requirements (comma separated):</Text>
//         <TextInput
//           style={styles.reqInput}
//           value={requirements}
//           onChangeText={setRequirements}
//           placeholder="pandas, requests"
//           placeholderTextColor="#555"
//           autoCapitalize="none"
//         />
//         <TouchableOpacity 
//           style={styles.actionButton} 
//           onPress={() => sendCommand('install', requirements)}
//         >
//           <Text style={styles.btnText}>INSTALL DEPENDENCIES</Text>
//         </TouchableOpacity>
//       </View>

//       {/* CODE SECTION */}
//       <View style={styles.editorContainer}>
//         <Text style={styles.label}>Main.py:</Text>
//         <TextInput
//           style={styles.codeInput}
//           multiline
//           value={code}
//           onChangeText={setCode}
//           autoCapitalize="none"
//           autoCorrect={false}
//         />
//         <TouchableOpacity 
//           style={[styles.actionButton, styles.runButton]} 
//           onPress={() => sendCommand('run', code)}
//         >
//           <Text style={styles.btnText}>RUN CODE</Text>
//         </TouchableOpacity>
//       </View>

//       {/* CONSOLE OUTPUT */}
//       <View style={styles.consoleContainer}>
//         <Text style={styles.label}>Console Output ({status}):</Text>
//         <ScrollView style={styles.console} nestedScrollEnabled={true}>
//           {logs.map((log, index) => (
//             <Text key={index} style={styles.logText}>{log}</Text>
//           ))}
//         </ScrollView>
//       </View>
//     </SafeAreaView>
//   );
// }

// const styles = StyleSheet.create({
//   container: { flex: 1, backgroundColor: '#1e1e1e', paddingTop: Platform.OS === 'android' ? 40 : 0 },
//   header: { paddingHorizontal: 20, paddingTop: 20, marginBottom: 15 },
//   title: { fontSize: 20, fontWeight: 'bold', color: '#fff', marginBottom: 10 },
//   ipInput: { backgroundColor: '#333', color: '#fff', padding: 10, borderRadius: 5 },
  
//   section: { paddingHorizontal: 20, marginBottom: 15 },
//   label: { color: '#aaa', marginBottom: 5, fontSize: 12, fontWeight: 'bold' },
  
//   reqInput: { backgroundColor: '#252526', color: '#d4d4d4', padding: 10, borderRadius: 5, marginBottom: 10 },
  
//   editorContainer: { flex: 1, paddingHorizontal: 20, marginBottom: 10 },
//   codeInput: { 
//     flex: 1, 
//     backgroundColor: '#252526', 
//     color: '#d4d4d4', 
//     padding: 10, 
//     borderRadius: 5, 
//     marginBottom: 10,
//     fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace', 
//     textAlignVertical: 'top' 
//   },
  
//   actionButton: { backgroundColor: '#333', padding: 12, borderRadius: 5, alignItems: 'center' },
//   runButton: { backgroundColor: '#0e639c' },
//   btnText: { color: '#fff', fontWeight: 'bold', fontSize: 14 },
  
//   consoleContainer: { flex: 1, paddingHorizontal: 20, paddingBottom: 20 },
//   console: { backgroundColor: '#000', borderRadius: 5, padding: 10 },
//   logText: { color: '#0f0', fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace', fontSize: 12 },
// });