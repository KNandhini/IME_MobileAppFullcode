import React, { useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { AppText as Text } from './IMEText';
import { BASE_URL } from '../utils/api';

export function getChatPhotoUri(photo) {
  const blob = photo?.profilePhotoBase64;
  if (blob) return blob.startsWith('data:') ? blob : 'data:image/jpeg;base64,' + blob;

  const path = photo?.profilePhotoPath?.trim();
  if (!path) return null;
  return /^(https?:|data:)/i.test(path) ? path : BASE_URL + '/' + path.replace(/^\/+/, '');
}

export default function ChatAvatar({ uri, name, style, initialStyle }) {
  const [failedUri, setFailedUri] = useState(null);

  return (
    <View style={[style, styles.frame]}>
      {uri && failedUri !== uri ? (
        <Image source={{ uri }} style={styles.image} onError={() => setFailedUri(uri)} />
      ) : (
        <Text style={initialStyle}>{(name?.trim() || 'M').charAt(0).toUpperCase()}</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { overflow: 'hidden' },
  image: { width: '100%', height: '100%' },
});
