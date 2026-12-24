import { logError } from '../utils/errorHandler';
import { getSafeErrorMessage } from '../utils/errorHandler';
import GradientHeader from '../components/GradientHeader';
import { COLORS } from './theme';
import React, { useEffect, useState } from 'react';
import { View, ScrollView, TouchableOpacity, StatusBar, Image, Modal, ActivityIndicator, StyleSheet, Alert, Platform } from 'react-native';
import { AppText as Text } from '../components/IMEText';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { circularService } from '../services/circularService';
import { CircularDetailScreenStyles as styles } from './screenStyles';

const NAVY = COLORS.primary;
const GOLD = COLORS.accent;

// Fallback styles for pieces not yet defined in CircularDetailScreenStyles
// (badge / chip / description card). These merge on top of `styles.*` so
// if those keys get added to the stylesheet later, this still works —
// array styles let the later object win on any overlapping keys.
const local = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    backgroundColor: '#FEF3E2',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 20,
    marginBottom: 10,
  },
  badgeText: {
    color: GOLD,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
  chipWrap: {
    marginBottom: 6,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    backgroundColor: '#EAF1FB',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  chipText: {
    color: NAVY,
    fontSize: 13,
    fontWeight: '600',
  },
  descCard: {
    backgroundColor: COLORS.white,
    borderRadius: 14,
    padding: 16,
    marginTop: 16,
    marginBottom: 8,
    shadowColor: '#000',
    shadowOpacity: 0.05,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  descLabel: {
    color: GOLD,
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
    marginBottom: 8,
  },
  descText: {
    color: COLORS.secondary,
    fontSize: 14,
    lineHeight: 20,
  },
});

const MIME_TYPES = {
  pdf: 'application/pdf',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  gif: 'image/gif',
  webp: 'image/webp',
  mp4: 'video/mp4',
  mov: 'video/quicktime',
  m4v: 'video/mp4',
  avi: 'video/x-msvideo',
  mkv: 'video/x-matroska',
  '3gp': 'video/3gpp',
  webm: 'video/webm',
};

const getMimeType = (fileName = '') => {
  const ext = fileName.split('.').pop()?.toLowerCase();
  return MIME_TYPES[ext] || 'application/octet-stream';
};

const CircularDetailScreen = ({ route, navigation }) => {
  const { item } = route.params || {};
  const [attachments, setAttachments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [imgViewer, setImgViewer] = useState(null);
  const [downloadingId, setDownloadingId] = useState(null);

  const [failedImages, setFailedImages] = useState({});
  const [loadFailed, setLoadFailed] = useState(false);
  const circularId = item?.circularId;

  useEffect(() => {
    if (!circularId) return;
    let active = true;
    const load = async () => {
      setLoading(true);
      setLoadFailed(false);
      setFailedImages({});
      try {
        const [res, token] = await Promise.all([
          circularService.getById(circularId),
          AsyncStorage.getItem('authToken'),
        ]);
        if (!active) return;
        if (!res?.success || !token) throw new Error('Unable to load attachments.');
        const headers = { Authorization: 'Bearer ' + token };
        setAttachments((res.data?.attachments ?? []).map(att => {
          const attachmentId = att.attachmentId ?? att.AttachmentId;
          const uri = circularService.getAttachmentUrl(attachmentId);
          return {
            attachmentId,
            fileName: att.fileName || att.FileName || 'Attachment',
            source: uri ? { uri, headers } : null,
          };
        }));
      } catch {
        if (active) setLoadFailed(true);
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => { active = false; };
  }, [circularId]);

  if (!item) return null;

  const isImage = (path = '') => /\.(jpg|jpeg|png|gif|webp)(\?.*)?$/i.test(path);

  const handleDownloadAttachment = async (att) => {
    const { source, fileName, attachmentId } = att;
    if (!source) return;

    setDownloadingId(attachmentId);
    const safeName = fileName.replace(/[^a-zA-Z0-9._-]/g, '_');
    const tempUri = FileSystem.cacheDirectory + 'circular-' + attachmentId + '-' + safeName;
    let failureMessage = 'Could not download the attachment. Check your connection and try again.';
    let failureStage = 'download';
    try {
      const token = await AsyncStorage.getItem('authToken');
      if (!token) {
        failureMessage = 'Please sign in again.';
        throw new Error(failureMessage);
      }
      const downloadResult = await FileSystem.downloadAsync(source.uri, tempUri, {
        headers: { Authorization: 'Bearer ' + token },
      });
      if (downloadResult.status !== 200) {
        failureMessage = downloadResult.status === 401
          ? 'Please sign in again.'
          : downloadResult.status === 403
            ? 'You do not have permission to download this attachment.'
            : downloadResult.status === 404
              ? 'The attachment was not found on the server.'
              : getSafeErrorMessage(downloadResult.status, 'The server could not provide the attachment.');
        throw new Error(`Download failed (HTTP ${downloadResult.status}).`);
      }

      const mimeType = getMimeType(fileName);

      if (Platform.OS === 'android') {
        failureStage = 'save';
        failureMessage = 'The attachment downloaded, but could not be saved to that folder. Choose another folder and try again.';
        const perm = await FileSystem.StorageAccessFramework.requestDirectoryPermissionsAsync();
        if (!perm.granted) {
          Alert.alert(
            'Permission needed',
            'Choose a folder where the attachment can be saved.'
          );
          return;
        }

        const fileContent = await FileSystem.readAsStringAsync(tempUri, {
          encoding: FileSystem.EncodingType.Base64,
        });

        const destUri = await FileSystem.StorageAccessFramework.createFileAsync(
          perm.directoryUri,
          fileName,
          mimeType
        );
        await FileSystem.writeAsStringAsync(destUri, fileContent, {
          encoding: FileSystem.EncodingType.Base64,
        });

        Alert.alert('Saved', `"${fileName}" was saved to the folder you selected.`);
      } else {
        failureStage = 'share';
        failureMessage = 'The attachment downloaded, but could not be opened for sharing.';
        const canShare = await Sharing.isAvailableAsync();
        if (!canShare) {
          Alert.alert('Save unavailable', 'Sharing is unavailable on this device.');
          return;
        }
        await Sharing.shareAsync(tempUri, {
          mimeType,
          dialogTitle: `Save "${fileName}"`,
        });
      }
    } catch (err) {
      logError(`Circular attachment ${failureStage} error:`, err);
      Alert.alert('Download Failed', failureMessage);
    } finally {
      await FileSystem.deleteAsync(tempUri, { idempotent: true }).catch(() => {});
      setDownloadingId(null);
    }
  };

  const publishDate = item.publishDate
    ? new Date(item.publishDate).toLocaleDateString('en-IN', {
      day: '2-digit', month: 'long', year: 'numeric',
    })
    : '';

  return (
    <View style={styles.root}>
      <StatusBar backgroundColor={COLORS.headerStart} barStyle="light-content" />

      {/* Header */}
      <GradientHeader style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.headerBtn}>
          <MaterialCommunityIcons name="arrow-left" size={22} color={COLORS.white} />
        </TouchableOpacity>
        <Text style={styles.headerTitle} numberOfLines={1}>Circular</Text>
        <View style={styles.headerBtn} />
      </GradientHeader>

      <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>

        {/* Badge */}
        <View style={[styles.badge, local.badge]}>
          <MaterialCommunityIcons name="file-document-outline" size={14} color={GOLD} />
          <Text style={[styles.badgeText, local.badgeText]}>Circular</Text>
        </View>

        {/* Circular number chip */}
        {item.circularNumber ? (
          <View style={[styles.chipWrap, local.chipWrap]}>
            <View style={[styles.chip, local.chip]}>
              <MaterialCommunityIcons name="tag-outline" size={14} color={NAVY} />
              <Text style={[styles.chipText, local.chipText]}>{item.circularNumber}</Text>
            </View>
          </View>
        ) : null}

        {/* Title */}
        <Text style={styles.title}>{item.title}</Text>

        {/* Date + gold bar */}
        <View style={styles.metaRow}>
          <MaterialCommunityIcons name="calendar-outline" size={15} color={GOLD} />
          <Text style={styles.metaText}>{publishDate || 'Date not specified'}</Text>
        </View>
        <View style={styles.goldDivider} />

        {/* Description */}
        {item.description ? (
          <View style={[styles.descCard, local.descCard]}>
            <Text style={[styles.descLabel, local.descLabel]}>About this circular</Text>
            <Text style={[styles.descText, local.descText]}>{item.description}</Text>
          </View>
        ) : (
          <Text style={styles.noDesc}>No additional details provided.</Text>
        )}

        {/* ── Attachments ── */}
        <View style={styles.attachSection}>
          <Text style={styles.attachLabel}>Attachments</Text>

          {loading ? (
            <ActivityIndicator size="small" color={GOLD} style={{ marginTop: 10 }} />
          ) : loadFailed ? (
            <Text style={styles.noAttach}>Could not load attachments. Reopen the circular to retry.</Text>
          ) : attachments.length === 0 ? (
            <Text style={styles.noAttach}>No attachments.</Text>
          ) : (
            attachments.map((att, index) => {
              const { attachmentId, fileName, source } = att;
              const busy = downloadingId != null;
              if (!source) {
                return <Text key={index} style={styles.noAttach}>{fileName} is unavailable.</Text>;
              }
              return (
                <View key={attachmentId}>
                  {isImage(fileName) && (failedImages[attachmentId] ? (
                    <Text style={styles.attachHint}>Preview unavailable. Try downloading the image.</Text>
                  ) : (
                    <TouchableOpacity onPress={() => setImgViewer(source)} activeOpacity={0.85}>
                      <Image
                        source={source}
                        style={styles.attachImage}
                        resizeMode="contain"
                        onError={() => setFailedImages(prev => ({ ...prev, [attachmentId]: true }))}
                      />
                      <Text style={styles.attachHint}>Tap to enlarge</Text>
                    </TouchableOpacity>
                  ))}
                  <TouchableOpacity
                    style={styles.downloadBtn}
                    onPress={() => handleDownloadAttachment(att)}
                    disabled={busy}
                    accessibilityLabel={'Download ' + fileName}
                  >
                    {downloadingId === attachmentId
                      ? <ActivityIndicator size="small" color={COLORS.white} />
                      : <MaterialCommunityIcons name="download-outline" size={18} color={COLORS.white} />}
                    <Text style={[styles.downloadText, { flexShrink: 1 }]}>{fileName}</Text>
                  </TouchableOpacity>
                </View>
              );
            })
          )}
        </View>

      </ScrollView>

      {/* Image viewer modal */}
      <Modal
        visible={!!imgViewer}
        transparent
        animationType="fade"
        onRequestClose={() => setImgViewer(null)}
      >
        <View style={styles.viewerOverlay}>
          <TouchableOpacity style={styles.viewerClose} onPress={() => setImgViewer(null)}>
            <MaterialCommunityIcons name="close" size={26} color={COLORS.white} />
          </TouchableOpacity>
          {imgViewer && (
            <Image
              source={imgViewer}
              style={styles.viewerImage}
              resizeMode="contain"
            />
          )}
        </View>
      </Modal>
    </View>
  );
};



export default CircularDetailScreen;