import React from 'react';
import { View, TouchableOpacity, StyleSheet, ActivityIndicator } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AppText as Text } from './IMEText';
import { COLORS } from '../screens/theme';

const NoInternetScreen = ({ onRetry, checking }) => (
  <View style={styles.container}>
    <Ionicons name="cloud-offline-outline" size={72} color={COLORS.accent} />
    <Text style={styles.title}>No internet connection</Text>
    <Text style={styles.message}>
      Please turn on your internet (Wi-Fi or mobile data) and check your connection, then try again.
    </Text>
    <TouchableOpacity style={styles.button} onPress={onRetry} disabled={checking} activeOpacity={0.8}>
      {checking ? (
        <ActivityIndicator color={COLORS.dark} />
      ) : (
        <Text style={styles.buttonText}>Try again</Text>
      )}
    </TouchableOpacity>
  </View>
);

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.dark,
    padding: 28,
  },
  title: { fontSize: 22, fontWeight: '700', color: COLORS.white, marginTop: 20, marginBottom: 10, textAlign: 'center' },
  message: { fontSize: 15, color: COLORS.textLightMuted, textAlign: 'center', lineHeight: 22, marginBottom: 28 },
  button: {
    backgroundColor: COLORS.accent,
    minWidth: 160,
    height: 46,
    paddingHorizontal: 28,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: { fontSize: 15, fontWeight: '700', color: COLORS.dark },
});

export default NoInternetScreen;