import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Image, KeyboardAvoidingView, Modal, Platform, ScrollView, StatusBar, TouchableOpacity, View } from 'react-native';
import { Menu, TextInput } from 'react-native-paper';
import DateTimePicker from '@react-native-community/datetimepicker';
import * as ImagePicker from 'expo-image-picker';
import * as FileSystem from 'expo-file-system/legacy';
import GradientHeader from '../components/GradientHeader';
import { AppText as Text } from '../components/IMEText';
import { clubService } from '../services/clubService';
import { districtService } from '../services/districtService';
import { memberService } from '../services/memberService';
import { BASE_URL } from '../utils/api';
import { getSafeErrorMessage } from '../utils/errorHandler';
import { ProfileEditScreenStyles as styles, InputTheme as inputTheme } from './screenStyles';
import { COLORS } from './theme';

const GENDERS = ['Male', 'Female', 'Transgender', 'Other'];
const OCCUPATIONS = ['Employed', 'Self Employed', 'Unemployed'];
const toOptions = values => values.map(value => ({ id: value, label: value }));
const sameId = (left, right) => String(left) === String(right);

const MemberEditScreen = ({ route, navigation }) => {
  const { member } = route.params;
  const memberId = member.memberId ?? member.MemberId;
  const [form, setForm] = useState(() => ({
    fullName: member.fullName ?? '',
    email: member.email ?? '',
    contactNumber: member.contactNumber ?? '',
    address: member.address ?? '',
    gender: member.gender ?? '',
    dateOfBirth: member.dateOfBirth?.slice(0, 10) ?? '',
    age: member.age == null ? '' : String(member.age),
    country: member.countryId == null ? null : { id: member.countryId, label: member.countryName },
    state: member.stateId == null ? null : { id: member.stateId, label: member.stateName },
    district: member.districtId == null ? null : { id: member.districtId, label: member.districtName },
    club: member.clubId == null ? null : { id: member.clubId, label: member.clubName },
    occupation: member.occupation ?? '',
    occupationDetails: member.occupationDetails ?? '',
    qualification: member.qualification ?? '',
  }));
  const [regionResult, setRegionResult] = useState(null);
  const district = form.district;
  const currentRegion = district && regionResult?.district === district ? regionResult : null;
  const regionLoading = !!district && !currentRegion;
  const regionError = currentRegion?.error;
  const selectedRegion = currentRegion?.region;

  useEffect(() => {
    if (!district?.id) return;
    let active = true;
    clubService.getByDistrict(district.id).then(res => {
      if (!active) return;
      const options = res.success && Array.isArray(res.data) ? res.data : null;
      if (options?.length === 1) {
        setRegionResult({ district, region: options[0] });
      } else {
        const error = !options ? 'Unable to load region. Reselect the district to retry.'
          : options.length ? 'Multiple regions are assigned to this district. Contact an administrator.'
          : 'No region is assigned to this district.';
        setRegionResult({ district, error });
      }
    });
    return () => { active = false; };
  }, [district]);
  const clubId = district ? selectedRegion?.clubId : form.club?.id;
  const [errors, setErrors] = useState({});
  const [picker, setPicker] = useState(null);
  const [menu, setMenu] = useState(null);
  const [showDatePicker, setShowDatePicker] = useState(false);
  const pickerRequest = useRef(0);
  const [newPhoto, setNewPhoto] = useState(null);
  const [saving, setSaving] = useState(false);
  const saveInProgress = useRef(false);

  const showsOccupationDetails = form.occupation === 'Employed' ||
    form.occupation === 'Self Employed' || !!form.occupationDetails;
  const showsQualification = !!form.occupation || !!form.qualification;

  const selectedPhoto = member.profilePhoto ?? member.ProfilePhoto ?? member.photo ?? member.Photo;
  const photoPath = member.profilePhotoPath;
  const existingPhoto = selectedPhoto
    ? (selectedPhoto.startsWith('data:') ? selectedPhoto : 'data:image/jpeg;base64,' + selectedPhoto)
    : photoPath && (/^https?:/i.test(photoPath) ? photoPath : BASE_URL + '/' + photoPath.replace(/^\/+/, ''));
  const photoUri = newPhoto?.uri || existingPhoto;

  const update = (key, value) => {
    setForm(previous => ({ ...previous, [key]: value }));
    setErrors(previous => ({ ...previous, [key]: undefined }));
  };

  const dismissPicker = () => {
    pickerRequest.current += 1;
    setPicker(null);
  };

  const openLocation = async (key, label, loadOptions) => {
    const request = ++pickerRequest.current;
    setPicker({ key, label, loading: true, options: [] });
    try {
      const res = await loadOptions();
      if (request !== pickerRequest.current) return;
      const options = (res.data ?? []).map(item => ({
        id: item[key + 'Id'],
        label: item[key + 'Name'],
      }));
      setPicker({
        key, label, options,
        error: res.success ? null : getSafeErrorMessage(res),
      });
    } catch (error) {
      if (request === pickerRequest.current) {
        setPicker({ key, label, options: [], error: getSafeErrorMessage(error) });
      }
    }
  };

  const selectOption = (key, option) => {
    setMenu(null);
    if (key !== 'district' && sameId(form[key]?.id ?? form[key], option.id)) {
      dismissPicker();
      return;
    }
    setForm(previous => ({
      ...previous,
      [key]: ['country', 'state', 'district'].includes(key) ? { ...option } : option.id,
      ...(key === 'country' && { state: null, district: null, club: null }),
      ...(key === 'state' && { district: null, club: null }),
      ...(key === 'district' && { club: null }),
      ...(key === 'occupation' && option.id === 'Unemployed' && { occupationDetails: '' }),
    }));
    setErrors(previous => ({ ...previous, [key]: undefined }));
    dismissPicker();
  };

  const pickPhoto = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Permission needed', 'Allow access to the photo library to change the profile photo.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8 });
    if (result.canceled) return;
    const photo = result.assets[0];
    if (photo.mimeType && !['image/jpeg', 'image/png'].includes(photo.mimeType)) {
      Alert.alert('Unsupported format', 'Please select a JPG or PNG image.');
      return;
    }
    if (photo.fileSize && photo.fileSize > 2 * 1024 * 1024) {
      Alert.alert('File too large', 'Please select an image up to 2 MB.');
      return;
    }
    setNewPhoto(photo);
  };

  const handleSave = async () => {
    if (saveInProgress.current) return;
    const nextErrors = {};
    const email = form.email.trim();
    const dob = form.dateOfBirth.trim();
    const parsedDob = new Date(dob + 'T00:00:00Z');
    if (!form.fullName.trim()) nextErrors.fullName = 'Full name is required.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) nextErrors.email = 'Enter a valid email.';
    if (form.contactNumber && !/^\d{10}$/.test(form.contactNumber)) {
      nextErrors.contactNumber = 'Contact number must be 10 digits.';
    }
    if (dob && (!/^\d{4}-\d{2}-\d{2}$/.test(dob) || !Number.isFinite(parsedDob.getTime()) ||
      parsedDob.toISOString().slice(0, 10) !== dob || parsedDob > new Date())) {
      nextErrors.dateOfBirth = 'Enter a valid date as YYYY-MM-DD.';
    }
    if (!sameId(form.country?.id, member.countryId ?? undefined) ||
        !sameId(form.state?.id, member.stateId ?? undefined) ||
        !sameId(form.district?.id, member.districtId ?? undefined) ||
        !sameId(clubId, member.clubId ?? undefined) || (district && !selectedRegion)) {
      if (!form.country) nextErrors.country = 'Select a country.';
      if (!form.state) nextErrors.state = 'Select a state.';
      if (!form.district) nextErrors.district = 'Select a district.';
      if (!clubId) nextErrors.club = regionError || 'Region is required.';
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;

    saveInProgress.current = true;
    setSaving(true);
    try {
      const profilePhoto = newPhoto && await FileSystem.readAsStringAsync(newPhoto.uri, {
        encoding: FileSystem.EncodingType.Base64,
      });

      const res = await memberService.updateProfile(memberId, {
        fullName: form.fullName.trim(),
        email,
        contactNumber: form.contactNumber,
        address: form.address.trim(),
        place: member.place,
        gender: form.gender,
        dateOfBirth: dob ? `${dob}T00:00:00` : null,
        age: form.age === '' ? null : Number(form.age),
        countryId: form.country?.id ?? null,
        stateId: form.state?.id ?? null,
        districtId: form.district?.id ?? null,
        clubId: clubId ? String(clubId) : null,
        occupation: form.occupation,
        occupationDetails: form.occupationDetails.trim(),
        qualification: form.qualification.trim(),
        ...(profilePhoto && { profilePhoto }),
      });

      if (!res.success) {
        Alert.alert('Update failed', getSafeErrorMessage(res));
        return;
      }
      Alert.alert('Success', 'Member updated successfully.', [
        { text: 'OK', onPress: () => navigation.goBack() },
      ]);
    } catch (error) {
      Alert.alert('Update failed', getSafeErrorMessage(error));
    } finally {
      saveInProgress.current = false;
      setSaving(false);
    }
  };


  const outlinedInput = (label, props) => (
    <TextInput label={label} mode="outlined" theme={inputTheme} style={styles.input} {...props} />
  );

  const fieldError = key => !!errors[key] && <Text style={styles.error}>{errors[key]}</Text>;

  const input = (key, label, props = {}) => (
    <>
      {outlinedInput(label, {
        value: form[key],
        onChangeText: value => update(key, value),
        editable: !saving,
        error: !!errors[key],
        ...props,
      })}
      {fieldError(key)}
    </>
  );

  const select = (key, label, value, onPress, { disabled = false, icon = 'chevron-down' } = {}) => (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={value ? label + ', ' + value : label}
      onPress={onPress}
      disabled={disabled || saving}
    >
      <View pointerEvents="none">
        {outlinedInput(label, {
          value, disabled, editable: false, error: !!errors[key],
          right: <TextInput.Icon icon={icon} />,
        })}
      </View>
    </TouchableOpacity>
  );

  const dropdown = (key, label, options) => (
    <>
      <Menu
        visible={menu === key}
        onDismiss={() => setMenu(null)}
        anchor={select(key, label, form[key], () => setMenu(key))}
      >
        {toOptions(options).map(option => (
          <Menu.Item key={option.id} title={option.label} onPress={() => selectOption(key, option)} />
        ))}
      </Menu>
      {fieldError(key)}
    </>
  );

  const locationLabel = option => option?.label || (option ? String(option.id) : '');
  const today = new Date();
  const selectedDate = new Date(form.dateOfBirth + 'T00:00:00');
  const pickerDate = Number.isFinite(selectedDate.getTime()) && selectedDate <= today ? selectedDate : today;

  const changeDateOfBirth = (event, date) => {
    setShowDatePicker(false);
    if (event.type !== 'set' || !date) return;
    const year = date.getFullYear();
    const month = date.getMonth();
    const day = date.getDate();
    const dateOfBirth = [year, String(month + 1).padStart(2, '0'), String(day).padStart(2, '0')].join('-');
    if (dateOfBirth === form.dateOfBirth) return;
    const birthdayPending = today.getMonth() < month || (today.getMonth() === month && today.getDate() < day);
    const age = today.getFullYear() - year - Number(birthdayPending);
    setForm(previous => ({ ...previous, dateOfBirth, age: String(age) }));
    setErrors(previous => ({ ...previous, dateOfBirth: undefined }));
  };

  return (
    <View style={{ flex: 1, backgroundColor: COLORS.dark }}>
      <StatusBar backgroundColor={COLORS.headerStart} barStyle="light-content" />
      <GradientHeader style={styles.navbar}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.navSide} disabled={saving}>
          <Text style={styles.navCancel}>Cancel</Text>
        </TouchableOpacity>
        <Text style={styles.navTitle}>Edit Member</Text>
        <TouchableOpacity onPress={handleSave} style={styles.navSide} disabled={saving}>
          {saving ? <ActivityIndicator size="small" color={COLORS.accent} /> : <Text style={styles.navSave}>Save</Text>}
        </TouchableOpacity>
      </GradientHeader>

      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <ScrollView style={styles.scrollContainer} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={styles.profileContainer}>
            <TouchableOpacity accessibilityRole="button" accessibilityLabel="Change profile photo" onPress={pickPhoto} disabled={saving}>
              {photoUri ? (
                <Image source={{ uri: photoUri }} style={styles.profileImage} />
              ) : (
                <View style={styles.profilePlaceholder}>
                  <Text style={styles.profileInitial}>{form.fullName.trim().charAt(0).toUpperCase() || 'U'}</Text>
                </View>
              )}
            </TouchableOpacity>
          </View>

          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Personal Information</Text>
            {input('fullName', 'Full Name *', { maxLength: 150 })}
            {input('email', 'Email *', { maxLength: 100, keyboardType: 'email-address', autoCapitalize: 'none' })}
            {input('contactNumber', 'Contact Number', {
              keyboardType: 'number-pad', maxLength: 10,
              onChangeText: value => update('contactNumber', value.replace(/\D/g, '')),
            })}
            {input('address', 'Address', { multiline: true, maxLength: 250 })}
          </View>

          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Location</Text>
            {select('country', 'Country', locationLabel(form.country),
              () => openLocation('country', 'Country', () => clubService.getCountries()))}
            {fieldError('country')}
            {select('state', 'State', locationLabel(form.state),
              () => openLocation('state', 'State', () => clubService.getStatesByCountry(form.country.id)),
              { disabled: !form.country })}
            {fieldError('state')}
            {form.state &&
              select('district', 'District', locationLabel(form.district), () =>
                openLocation('district', 'District', async () => {
                  const res = await districtService.getByState(form.state.id);
                  return {
                    ...res,
                    data: res.data?.map(item => ({ districtId: item.id, districtName: item.district })),
                  };
                }))}
            {!!member.membershipNumber && (
              <Text style={styles.membershipNumber}>Membership Number: {member.membershipNumber}</Text>
            )}
            {outlinedInput(regionLoading ? 'Loading region...' : 'Region', {
              value: district ? selectedRegion?.clubName || '' : locationLabel(form.club),
              editable: false,
              error: !!regionError,
            })}
            {!!regionError && <Text style={styles.error}>{regionError}</Text>}
          </View>

          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Other Details</Text>
            {dropdown('gender', 'Gender', GENDERS)}
            {select('dateOfBirth', 'Date of Birth', form.dateOfBirth, () => setShowDatePicker(true), { icon: 'calendar' })}
            {fieldError('dateOfBirth')}
            {showDatePicker && (
              <DateTimePicker value={pickerDate} mode="date" maximumDate={today} onChange={changeDateOfBirth} />
            )}
            {input('age', 'Age', {
              keyboardType: 'number-pad', maxLength: 3,
              onChangeText: value => update('age', value.replace(/\D/g, '')),
            })}
            {outlinedInput('Status', { value: member.membershipStatus || '?', editable: false })}
          </View>

          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Occupation & Education</Text>
            {dropdown('occupation', 'Occupation', OCCUPATIONS)}
            {showsOccupationDetails && input('occupationDetails', 'Occupation Details')}
            {showsQualification && input('qualification', 'Educational Qualification')}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      <Modal visible={!!picker} transparent animationType="slide" onRequestClose={dismissPicker}>
        <View style={styles.pickerOverlay}>
          <View style={styles.pickerSheet}>
            <Text style={styles.pickerTitle}>Select {picker?.label}</Text>
            {picker?.loading ? <ActivityIndicator color={COLORS.accent} /> : (
              <FlatList
                style={{ maxHeight: 320 }}
                data={picker?.options ?? []}
                keyExtractor={option => String(option.id)}
                ListEmptyComponent={<Text style={styles.pickerEmpty}>{picker?.error || 'No options available.'}</Text>}
                renderItem={({ item }) => {
                  const key = picker?.key;
                  const selected = sameId(form[key]?.id, item.id);
                  return (
                    <TouchableOpacity
                      accessibilityRole="button"
                      accessibilityState={{ selected }}
                      style={[styles.pickerItem, selected && styles.pickerItemActive]}
                      onPress={() => selectOption(key, item)}
                    >
                      <Text style={[styles.pickerItemText, selected && styles.pickerItemTextActive]}>{item.label}</Text>
                    </TouchableOpacity>
                  );
                }}
              />
            )}
            <TouchableOpacity style={styles.pickerCancel} onPress={dismissPicker}>
              <Text style={styles.pickerCancelText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
};

export default MemberEditScreen;
