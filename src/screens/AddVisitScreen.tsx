import { useState } from 'react';
import { Alert, Image, KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import NetInfo from '@react-native-community/netinfo';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { RootStackParamList } from '../../App';
import { visitRepository } from '../database/visitRepository';
import { removeStoredVisitPhoto, storeVisitPhoto } from '../services/photoStorage';
import { mockSendVisit, syncVisits } from '../services/syncService';
import { OUTCOMES, type Outcome } from '../types/visit';

const ink = '#172B3A';
type Navigation = NativeStackNavigationProp<RootStackParamList, 'AddVisit'>;

export default function AddVisitScreen() {
  const navigation = useNavigation<Navigation>();
  const insets = useSafeAreaInsets();
  const [shopName, setShopName] = useState('');
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [note, setNote] = useState('');
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [photoMimeType, setPhotoMimeType] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [validation, setValidation] = useState('');

  const choosePhoto = async () => {
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        Alert.alert('Photo access needed', 'Allow photo access to attach a shop front image. You can also continue without a photo.');
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [4, 3], quality: 0.8 });
      if (!result.canceled && result.assets[0]) {
        setPhotoUri(result.assets[0].uri);
        setPhotoMimeType(result.assets[0].mimeType ?? null);
      }
    } catch {
      Alert.alert('Photos unavailable', 'The photo library could not be opened. You can still save the visit without a photo.');
    }
  };

  const takePhoto = async () => {
    try {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) {
        Alert.alert('Camera access needed', 'Allow camera access to take a shop front photo. You can also choose one from the gallery.');
        return;
      }
      const result = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [4, 3], quality: 0.8 });
      if (!result.canceled && result.assets[0]) {
        setPhotoUri(result.assets[0].uri);
        setPhotoMimeType(result.assets[0].mimeType ?? null);
      }
    } catch {
      Alert.alert('Camera unavailable', 'The camera could not be opened. You can choose a photo from the gallery instead.');
    }
  };

  const submit = async () => {
    if (!shopName.trim() || !outcome) {
      setValidation(!shopName.trim() ? 'Enter the shop name to continue.' : 'Choose the outcome of your visit.');
      return;
    }
    setSaving(true);
    setValidation('');
    let storedPhotoUri: string | null = null;
    try {
      if (photoUri) storedPhotoUri = await storeVisitPhoto(photoUri, photoMimeType);
      await visitRepository.create({ shopName: shopName.trim(), outcome, note: note.trim(), photoUri: storedPhotoUri });
    } catch {
      if (storedPhotoUri) {
        try { removeStoredVisitPhoto(storedPhotoUri); } catch { /* Keep the visit flow usable if cleanup fails. */ }
      }
      Alert.alert('Visit not saved', 'We could not save this visit and its photo on your device. Please try again.');
      setSaving(false);
      return;
    }

    // Network checks are deliberately post-save and non-blocking. A connectivity
    // lookup failure must never make a locally committed visit look unsaved.
    navigation.goBack();
    void NetInfo.fetch().then((network) => {
      if (network.isConnected && network.isInternetReachable !== false) {
        return syncVisits(visitRepository, mockSendVisit);
      }
    }).catch(() => undefined);
  };

  return (
    <KeyboardAvoidingView style={styles.screen} behavior="padding">
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.content, { paddingTop: insets.top + 18, paddingBottom: insets.bottom + 24 }]}>
        <Pressable onPress={() => navigation.goBack()} hitSlop={12} style={styles.back}><Text style={styles.backText}>‹  Today’s visits</Text></Pressable>
        <Text style={styles.eyebrow}>NEW FIELD NOTE</Text>
        <Text style={styles.title}>Log a visit</Text>
        <Text style={styles.intro}>Capture the details while they’re fresh. Your visit is saved on this device first.</Text>

        <Text style={styles.label}>Shop name <Text style={styles.required}>*</Text></Text>
        <TextInput value={shopName} onChangeText={(value) => { setShopName(value); setValidation(''); }} placeholder="e.g. Greenway Market" placeholderTextColor="#A4AFB2" style={styles.input} returnKeyType="next" accessibilityLabel="Shop name" />

        <Text style={[styles.label, styles.outcomeLabel]}>Visit outcome <Text style={styles.required}>*</Text></Text>
        <View style={styles.options}>{OUTCOMES.map((item) => {
          const selected = outcome === item;
          return <Pressable key={item} onPress={() => { setOutcome(item); setValidation(''); }} accessibilityRole="radio" accessibilityState={{ checked: selected }} style={[styles.option, selected && styles.optionSelected]}><View style={[styles.radio, selected && styles.radioSelected]}>{selected ? <View style={styles.radioInner} /> : null}</View><Text style={[styles.optionText, selected && styles.optionTextSelected]}>{item}</Text></Pressable>;
        })}</View>

        <Text style={[styles.label, styles.photoLabel]}>Shop front photo <Text style={styles.optional}>OPTIONAL</Text></Text>
        {photoUri ? (
          <View style={styles.photoPreviewRow}>
            <Image source={{ uri: photoUri }} style={styles.photoPreview} />
            <View style={styles.photoPreviewCopy}><Text style={styles.photoSelected}>Photo attached</Text><Text style={styles.photoHint}>Saved with this visit on your device.</Text></View>
            <Pressable onPress={() => { setPhotoUri(null); setPhotoMimeType(null); }} accessibilityRole="button" accessibilityLabel="Remove photo" style={styles.removePhoto}><Text style={styles.removePhotoText}>×</Text></Pressable>
          </View>
        ) : (
          <View style={styles.photoActions}>
            <Pressable onPress={() => void choosePhoto()} disabled={saving} accessibilityRole="button" style={styles.photoButton}><Text style={styles.photoButtonIcon}>▧</Text><Text style={styles.photoButtonText}>Choose photo</Text></Pressable>
            <Pressable onPress={() => void takePhoto()} disabled={saving} accessibilityRole="button" style={styles.photoButton}><Text style={styles.photoButtonIcon}>◎</Text><Text style={styles.photoButtonText}>Take photo</Text></Pressable>
          </View>
        )}

        <Text style={[styles.label, styles.noteLabel]}>Visit note <Text style={styles.optional}>OPTIONAL</Text></Text>
        <TextInput value={note} onChangeText={setNote} placeholder="Add a detail to remember…" placeholderTextColor="#A4AFB2" style={[styles.input, styles.noteInput]} multiline textAlignVertical="top" maxLength={500} accessibilityLabel="Visit note" />
        {validation ? <Text style={styles.validation}>{validation}</Text> : null}

        <View style={styles.privacy}><Text style={styles.lock}>▣</Text><Text style={styles.privacyText}>Saved locally before sync. Works without internet.</Text></View>
        <Pressable onPress={() => void submit()} disabled={saving} accessibilityRole="button" style={({ pressed }) => [styles.save, saving && styles.saving, pressed && !saving && styles.pressed]}><Text style={styles.saveText}>{saving ? 'Saving visit…' : 'Save visit'}</Text><Text style={styles.arrow}>→</Text></Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({ screen: { flex: 1, backgroundColor: '#F4F7F6' }, content: { paddingHorizontal: 23 }, back: { marginBottom: 25 }, backText: { color: '#52716B', fontWeight: '700', fontSize: 13 }, eyebrow: { color: '#14805E', letterSpacing: 2, fontWeight: '800', fontSize: 10, marginBottom: 8 }, title: { color: ink, fontWeight: '800', fontSize: 30, letterSpacing: -0.7 }, intro: { color: '#71808A', fontSize: 12, lineHeight: 19, marginTop: 7, marginBottom: 27 }, label: { color: ink, fontSize: 12, fontWeight: '800', marginBottom: 9 }, required: { color: '#C45B48' }, input: { borderWidth: 1, borderColor: '#E0E8E5', backgroundColor: '#FFFFFF', height: 51, borderRadius: 12, paddingHorizontal: 14, color: ink, fontSize: 13 }, outcomeLabel: { marginTop: 24 }, options: { gap: 8 }, option: { flexDirection: 'row', alignItems: 'center', minHeight: 46, backgroundColor: '#FFFFFF', borderColor: '#E0E8E5', borderWidth: 1, borderRadius: 12, paddingHorizontal: 13 }, optionSelected: { borderColor: '#14805E', backgroundColor: '#F0F8F4' }, radio: { width: 17, height: 17, borderRadius: 9, borderWidth: 1.5, borderColor: '#B8C5C0', alignItems: 'center', justifyContent: 'center', marginRight: 10 }, radioSelected: { borderColor: '#14805E' }, radioInner: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#14805E' }, optionText: { color: '#52636B', fontSize: 12, fontWeight: '600' }, optionTextSelected: { color: '#176B53', fontWeight: '800' }, photoLabel: { marginTop: 23 }, photoActions: { flexDirection: 'row', gap: 10 }, photoButton: { flex: 1, height: 46, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#DDE7E3', borderRadius: 12, backgroundColor: '#FFFFFF' }, photoButtonIcon: { color: '#14805E', fontSize: 17, marginRight: 7 }, photoButtonText: { color: '#426257', fontSize: 11, fontWeight: '700' }, photoPreviewRow: { height: 76, borderRadius: 12, borderWidth: 1, borderColor: '#DDE7E3', backgroundColor: '#FFFFFF', flexDirection: 'row', alignItems: 'center', padding: 8 }, photoPreview: { height: 58, width: 72, borderRadius: 8, backgroundColor: '#EAF2EF' }, photoPreviewCopy: { flex: 1, marginLeft: 11 }, photoSelected: { color: ink, fontSize: 11, fontWeight: '800' }, photoHint: { color: '#71808A', fontSize: 10, marginTop: 4 }, removePhoto: { height: 30, width: 30, borderRadius: 15, backgroundColor: '#F3F5F4', alignItems: 'center', justifyContent: 'center' }, removePhotoText: { color: '#71808A', fontSize: 21, lineHeight: 23 }, noteLabel: { marginTop: 23 }, optional: { color: '#9AA7A4', fontSize: 9, letterSpacing: 1, marginLeft: 6 }, noteInput: { height: 88, paddingTop: 13 }, validation: { color: '#BD4B45', marginTop: 9, fontSize: 11, fontWeight: '600' }, privacy: { flexDirection: 'row', alignItems: 'center', paddingVertical: 15 }, lock: { color: '#14805E', marginRight: 9, fontSize: 13 }, privacyText: { color: '#73817D', fontSize: 11 }, save: { backgroundColor: '#14805E', height: 53, borderRadius: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'center' }, saving: { opacity: 0.65 }, pressed: { opacity: 0.82 }, saveText: { color: '#FFFFFF', fontWeight: '800', fontSize: 14 }, arrow: { color: '#FFFFFF', position: 'absolute', right: 19, fontSize: 20, top: 14 } });
