import React, { useState, useCallback, useEffect } from 'react';
import { View, ScrollView, Alert, Platform, StyleSheet, ActivityIndicator } from 'react-native';
import { Button } from 'react-native-paper';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { AppText as Text } from '../components/IMEText';
import { COLORS } from './theme';
import {
  readErrorLog,
  clearErrorLog,
  getErrorLogFilePath,
  getSafeErrorMessage,
} from '../utils/errorHandler';

const NAVY = COLORS.dark;
const GOLD = COLORS.accent;

const makeFileName = () =>
  `iuei-error-log-${new Date().toISOString().replace(/[:.]/g, '-')}`;

/**
 * Shows the app's error log (error-log.txt) and lets the user:
 *  - Save it to a normal phone folder (Android: Downloads etc. / iOS: Files)
 *  - Share it (WhatsApp, email, Drive ...)
 *  - Clear it
 */
const ErrorLogScreen = () => {
  const [logText, setLogText] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const loadLog = useCallback(async () => {
    setLoading(true);
    setLogText(await readErrorLog());
    setLoading(false);
  }, []);

  useEffect(() => {
    loadLog();
  }, [loadLog]);

  const hasLog = logText.trim().length > 0;

  const handleSave = async () => {
    if (!hasLog) return;
    setBusy(true);
    try {
      const fileName = makeFileName();

      if (Platform.OS === 'android') {
        const perm = await FileSystem.StorageAccessFramework.requestDirectoryPermissionsAsync();
        if (!perm.granted) {
          Alert.alert('Permission needed', 'Please choose a folder (for example Download) to save the error log.');
          return;
        }

        const destUri = await FileSystem.StorageAccessFramework.createFileAsync(
          perm.directoryUri,
          fileName,
          'text/plain'
        );
        await FileSystem.writeAsStringAsync(destUri, logText);
        Alert.alert('Saved', 'The error log was saved to the folder you selected.');
      } else {
        const canShare = await Sharing.isAvailableAsync();
        if (!canShare) {
          Alert.alert('Not available', 'Saving is not available on this device.');
          return;
        }
        await Sharing.shareAsync(getErrorLogFilePath(), {
          mimeType: 'text/plain',
          UTI: 'public.plain-text',
          dialogTitle: 'Save error log',
        });
      }
    } catch (err) {
      Alert.alert('Save Failed', getSafeErrorMessage(err, 'Could not save the error log.'));
    } finally {
      setBusy(false);
    }
  };

  const handleShare = async () => {
    if (!hasLog) return;
    setBusy(true);
    try {
      const canShare = await Sharing.isAvailableAsync();
      if (!canShare) {
        Alert.alert('Not available', 'Sharing is not available on this device.');
        return;
      }
      await Sharing.shareAsync(getErrorLogFilePath(), {
        mimeType: 'text/plain',
        UTI: 'public.plain-text',
        dialogTitle: 'Share error log',
      });
    } catch (err) {
      Alert.alert('Share Failed', getSafeErrorMessage(err, 'Could not share the error log.'));
    } finally {
      setBusy(false);
    }
  };

  const handleClear = () => {
    if (!hasLog) return;
    Alert.alert('Clear error log', 'Delete all saved errors from this device?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Clear',
        style: 'destructive',
        onPress: async () => {
          await clearErrorLog();
          setLogText('');
        },
      },
    ]);
  };

  return (
    <View style={styles.container}>
      <View style={styles.actions}>
        <Button
          mode="contained"
          onPress={handleSave}
          disabled={!hasLog || busy}
          buttonColor={NAVY}
          textColor={GOLD}
          style={styles.button}
        >
          Save to phone
        </Button>
        <Button
          mode="outlined"
          onPress={handleShare}
          disabled={!hasLog || busy}
          textColor={NAVY}
          style={styles.button}
        >
          Share
        </Button>
        <Button mode="outlined" onPress={loadLog} disabled={busy} textColor={NAVY} style={styles.button}>
          Refresh
        </Button>
        <Button
          mode="outlined"
          onPress={handleClear}
          disabled={!hasLog || busy}
          textColor="#f80511"
          style={styles.button}
        >
          Clear
        </Button>
      </View>

      {loading ? (
        <ActivityIndicator style={styles.loader} color={NAVY} />
      ) : (
        <ScrollView style={styles.logBox} contentContainerStyle={styles.logContent}>
          <Text selectable style={styles.logText}>
            {hasLog ? logText : 'No errors have been logged.'}
          </Text>
        </ScrollView>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F4F6FA', padding: 12 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', marginBottom: 10 },
  button: { marginRight: 8, marginBottom: 8 },
  loader: { marginTop: 40 },
  logBox: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E1E6EF',
  },
  logContent: { padding: 12 },
  logText: {
    fontSize: 11,
    lineHeight: 16,
    color: '#1E2A3A',
    fontFamily: Platform.OS === 'android' ? 'monospace' : 'Menlo',
  },
});

export default ErrorLogScreen;
