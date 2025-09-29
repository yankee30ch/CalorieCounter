import React, { useState, useMemo } from 'react';
import { StyleSheet, Text, View, Image, TouchableOpacity, ActivityIndicator, FlatList, TextInput, Alert } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as FileSystem from 'expo-file-system';
import { StatusBar } from 'expo-status-bar';

const API_URL = 'http://10.0.2.2:5050'; // Android emulator
// iOS simulator: http://localhost:5050
// Real device on same Wi-Fi: replace with your laptop's LAN IP

export default function App() {
  const [image, setImage] = useState(null);
  const [loading, setLoading] = useState(false);
  const [items, setItems] = useState([]);

  const totalCal = useMemo(() => {
    return items.reduce((sum, it) => sum + (it.kcalPer100g * (Number(it.grams) || 0) / 100), 0);
  }, [items]);

  async function pickImage() {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Permission needed', 'Please allow photo access');
      return;
    }
    const res = await ImagePicker.launchImageLibraryAsync({ quality: 0.8, base64: true });
    if (!res.canceled) {
      const asset = res.assets[0];
      setImage(asset.uri);
      await analyze(asset);
    }
  }

  async function takePhoto() {
    const { status } = await ImagePicker.requestCameraPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Permission needed', 'Please allow camera access');
      return;
    }
    const res = await ImagePicker.launchCameraAsync({ quality: 0.8, base64: true });
    if (!res.canceled) {
      const asset = res.assets[0];
      setImage(asset.uri);
      await analyze(asset);
    }
  }

  async function analyze(asset) {
    try {
      setLoading(true);
      let base64 = asset.base64;
      if (!base64) {
        base64 = await FileSystem.readAsStringAsync(asset.uri, { encoding: FileSystem.EncodingType.Base64 });
      }
      const res = await fetch(`${API_URL}/analyze`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ base64 })
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.detail || json.error || 'Failed');

      const hydrated = (json.items || []).map(it => ({
        ...it,
        grams: it.defaultGrams,
      }));
      setItems(hydrated);
    } catch (e) {
      console.error(e);
      Alert.alert('Oops', e.message);
    } finally {
      setLoading(false);
    }
  }

  function updateGrams(index, grams) {
    const next = [...items];
    next[index].grams = grams.replace(/[^0-9.]/g, '');
    setItems(next);
  }

  function FoodRow({ item, index }) {
    const itemCal = (item.kcalPer100g * (Number(item.grams) || 0)) / 100;
    return (
      <View style={styles.card}>
        <View style={{ flex: 1 }}>
          <Text style={styles.cardTitle}>{item.name}</Text>
          <Text style={styles.dim}>Confidence: {(item.confidence * 100).toFixed(0)}%</Text>
          <Text style={styles.dim}>{item.kcalPer100g} cal / 100g</Text>
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <TextInput
            style={styles.grams}
            keyboardType="numeric"
            value={String(item.grams)}
            onChangeText={(t) => updateGrams(index, t)}
          />
          <Text style={styles.dim}>grams</Text>
          <Text style={styles.kcal}>{Math.round(itemCal)} cal</Text>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <StatusBar style="light" />
      <Text style={styles.h1}>CalorieCam</Text>
      <Text style={styles.subtitle}>Snap a meal ➜ adjust portions ➜ get calories</Text>

      <View style={styles.actions}>
        <TouchableOpacity style={styles.btn} onPress={takePhoto}><Text style={styles.btnText}>Take Photo</Text></TouchableOpacity>
        <TouchableOpacity style={styles.btnOutline} onPress={pickImage}><Text style={styles.btnOutlineText}>Pick from Gallery</Text></TouchableOpacity>
      </View>

      {image && (
        <Image source={{ uri: image }} style={styles.preview} />
      )}

      {loading && <ActivityIndicator size="large" style={{ marginTop: 16 }} />}

      <FlatList
        style={{ width: '100%' }}
        data={items}
        keyExtractor={(it, idx) => it.name + idx}
        renderItem={({ item, index }) => <FoodRow item={item} index={index} />}
        ListEmptyComponent={!loading ? <Text style={styles.dim}>No items yet. Take a photo!</Text> : null}
        contentContainerStyle={{ paddingBottom: 120 }}
      />

      <View style={styles.totalBar}>
        <Text style={styles.totalText}>Total</Text>
        <Text style={styles.totalKcal}>{Math.round(totalCal)} cal</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0f172a', alignItems: 'center', paddingTop: 56 },
  h1: { color: 'white', fontSize: 28, fontWeight: '800' },
  subtitle: { color: '#cbd5e1', marginTop: 4 },
  actions: { flexDirection: 'row', gap: 12, marginTop: 16 },
  btn: { backgroundColor: '#22c55e', paddingHorizontal: 16, paddingVertical: 12, borderRadius: 14 },
  btnText: { color: 'white', fontWeight: '700' },
  btnOutline: { borderWidth: 1, borderColor: '#22c55e', paddingHorizontal: 16, paddingVertical: 12, borderRadius: 14 },
  btnOutlineText: { color: '#22c55e', fontWeight: '700' },
  preview: { width: '92%', height: 200, borderRadius: 16, marginTop: 16, resizeMode: 'cover' },
  card: { width: '92%', backgroundColor: '#111827', marginTop: 12, padding: 12, borderRadius: 16, flexDirection: 'row', gap: 12 },
  cardTitle: { color: 'white', fontWeight: '700', fontSize: 16 },
  dim: { color: '#9ca3af', fontSize: 12, marginTop: 4 },
  grams: { backgroundColor: '#0b1220', color: 'white', paddingHorizontal: 10, paddingVertical: 8, minWidth: 90, borderRadius: 12, textAlign: 'right' },
  kcal: { color: 'white', marginTop: 6, fontWeight: '700' },
  totalBar: { position: 'absolute', bottom: 0, left: 0, right: 0, backgroundColor: '#0b1220', padding: 16, borderTopWidth: 1, borderTopColor: '#1f2937', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  totalText: { color: '#cbd5e1', fontSize: 16 },
  totalKcal: { color: 'white', fontSize: 20, fontWeight: '800' }
});
