import { useState, useRef, useEffect } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Alert, ScrollView, TextInput, Animated, Modal } from 'react-native';
import { router } from 'expo-router';
import { Heart, KeyRound, X, Delete } from 'lucide-react-native';
import { useAuth } from '../lib/auth';
import { colors, typography, spacing, shadows } from '../lib/theme';
import { FaceIdIcon } from '../components/FaceIdIcon';

export default function LoginScreen() {
  const {
    login, loginWithSingpass, loginWithBiometric, loginWithPasscode,
    setupPasscode, biometricAvailable, biometricEnabled,
    biometricTypeName, passcodeSet, hasPreviousSession,
  } = useAuth();
  const [singpassLoading, setSingpassLoading] = useState(false);
  const [showPasscodeModal, setShowPasscodeModal] = useState(false);
  const [passcode, setPasscode] = useState('');
  const [passcodeError, setPasscodeError] = useState('');
  const [isSettingPasscode, setIsSettingPasscode] = useState(false);
  const [confirmPasscode, setConfirmPasscode] = useState('');
  const [step, setStep] = useState<'enter' | 'confirm'>('enter');
  const shakeAnim = useRef(new Animated.Value(0)).current;

  // Auto-trigger Face ID if available and enabled on mount
  useEffect(() => {
    if (biometricAvailable && biometricEnabled && hasPreviousSession) {
      handleFaceId();
    }
  }, [biometricAvailable, biometricEnabled, hasPreviousSession]);

  const handleSingpass = async () => {
    setSingpassLoading(true);
    const result = await loginWithSingpass();
    setSingpassLoading(false);
    if (result.ok) {
      // After first login, prompt to set passcode if not set
      if (!passcodeSet) {
        Alert.alert(
          'Set a Passcode',
          'Would you like to set a 6-digit passcode for quick login?',
          [
            { text: 'Later', style: 'cancel', onPress: () => router.replace('/(tabs)') },
            { text: 'Set Now', onPress: () => { setIsSettingPasscode(true); setShowPasscodeModal(true); } },
          ]
        );
      } else {
        router.replace('/(tabs)');
      }
    } else {
      Alert.alert('Login Failed', result.error || 'Unable to authenticate.');
    }
  };

  const handleFaceId = async () => {
    if (!hasPreviousSession) {
      Alert.alert(biometricTypeName, `Please log in with Singpass first to enable ${biometricTypeName}.`);
      return;
    }
    if (!biometricAvailable) {
      Alert.alert(biometricTypeName, `${biometricTypeName} is not available on this device.`);
      return;
    }
    const result = await loginWithBiometric();
    if (result.ok) {
      router.replace('/(tabs)');
    } else if (result.error) {
      // Don't show alert if user cancelled
      if (!result.error.includes('failed')) return;
    }
  };

  const handlePasscodePress = () => {
    if (!hasPreviousSession) {
      Alert.alert('Passcode', 'Please log in with Singpass first to set up a passcode.');
      return;
    }
    if (!passcodeSet) {
      setIsSettingPasscode(true);
    } else {
      setIsSettingPasscode(false);
    }
    setPasscode('');
    setConfirmPasscode('');
    setPasscodeError('');
    setStep('enter');
    setShowPasscodeModal(true);
  };

  const shakePasscode = () => {
    Animated.sequence([
      Animated.timing(shakeAnim, { toValue: 10, duration: 60, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: -10, duration: 60, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: 8, duration: 60, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: -8, duration: 60, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: 0, duration: 60, useNativeDriver: true }),
    ]).start();
  };

  const handlePasscodeDigit = async (digit: string) => {
    const current = step === 'confirm' ? confirmPasscode : passcode;
    if (current.length >= 6) return;
    const newCode = current + digit;

    if (step === 'confirm') {
      setConfirmPasscode(newCode);
      if (newCode.length === 6) {
        if (newCode === passcode) {
          await setupPasscode(newCode);
          setShowPasscodeModal(false);
          Alert.alert('Passcode Set', 'Your 6-digit passcode has been saved.');
          router.replace('/(tabs)');
        } else {
          setPasscodeError('Passcodes don\'t match. Try again.');
          shakePasscode();
          setTimeout(() => { setConfirmPasscode(''); setPasscodeError(''); }, 1000);
        }
      }
    } else {
      setPasscode(newCode);
      if (newCode.length === 6) {
        if (isSettingPasscode) {
          // Move to confirmation
          setStep('confirm');
          setPasscodeError('');
        } else {
          // Verify passcode
          const result = await loginWithPasscode(newCode);
          if (result.ok) {
            setShowPasscodeModal(false);
            router.replace('/(tabs)');
          } else {
            setPasscodeError('Incorrect passcode');
            shakePasscode();
            setTimeout(() => { setPasscode(''); setPasscodeError(''); }, 1000);
          }
        }
      }
    }
  };

  const handlePasscodeDelete = () => {
    if (step === 'confirm') {
      setConfirmPasscode(prev => prev.slice(0, -1));
    } else {
      setPasscode(prev => prev.slice(0, -1));
    }
  };

  const currentCode = step === 'confirm' ? confirmPasscode : passcode;

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>

        {/* ─── Top hero area — illustration + branding ─── */}
        <View style={styles.heroArea}>
          <View style={styles.heroTop}>
            <View style={styles.logoIcon}>
              <Heart size={28} color={colors.primary[600]} strokeWidth={2.5} />
            </View>
            <Text style={styles.brandName}>Med-SEAL</Text>
            <Text style={styles.brandSub}>Patient Portal</Text>
          </View>
          <Text style={styles.heroTagline}>Your Health, In Your Hands</Text>
        </View>

        {/* ─── Login buttons — NUHS pattern ─── */}
        <View style={styles.buttonArea}>

          {/* 1. Face ID — solid blue (primary) */}
          <TouchableOpacity style={styles.faceIdBtn} onPress={handleFaceId} activeOpacity={0.8}>
            <FaceIdIcon size={22} color={colors.white} />
            <Text style={styles.faceIdText}>Log in with {biometricTypeName}</Text>
          </TouchableOpacity>

          {/* 2. Passcode — outlined blue */}
          <TouchableOpacity style={styles.passcodeBtn} onPress={handlePasscodePress} activeOpacity={0.7}>
            <KeyRound size={18} color={colors.primary[600]} />
            <Text style={styles.passcodeText}>
              {passcodeSet ? 'Log in with passcode' : 'Set up passcode'}
            </Text>
          </TouchableOpacity>

          {/* Divider: "or" */}
          <View style={styles.divider}>
            <View style={styles.dividerLine} />
            <Text style={styles.dividerText}>or</Text>
            <View style={styles.dividerLine} />
          </View>

          {/* 3. Singpass — outlined with logo text (NUHS pattern) */}
          <TouchableOpacity style={styles.singpassBtn} onPress={handleSingpass} disabled={singpassLoading} activeOpacity={0.7}>
            {singpassLoading ? (
              <Text style={styles.singpassLabel}>Connecting...</Text>
            ) : (
              <Text style={styles.singpassLabel}>Log in with <Text style={styles.singpassBrand}>singpass</Text></Text>
            )}
          </TouchableOpacity>
        </View>

        {/* ─── Footer — NUHS pattern ─── */}
        <View style={styles.footer}>
          <Text style={styles.footerPartner}>in partnership with</Text>
          <View style={styles.footerLogos}>
            <Text style={styles.partnerName}>NUS</Text>
            <Text style={styles.partnerDot}>·</Text>
            <Text style={styles.partnerName}>Synapxe</Text>
            <Text style={styles.partnerDot}>·</Text>
            <Text style={styles.partnerName}>IMDA</Text>
          </View>
          <Text style={styles.footerVersion}>v2.1.0</Text>
        </View>

      </ScrollView>

      {/* ─── Passcode Modal ─── */}
      <Modal visible={showPasscodeModal} animationType="slide" presentationStyle="pageSheet">
        <View style={styles.modalContainer}>
          {/* Close button */}
          <TouchableOpacity style={styles.modalClose} onPress={() => setShowPasscodeModal(false)}>
            <X size={24} color={colors.gray[500]} />
          </TouchableOpacity>

          <View style={styles.modalContent}>
            <View style={styles.modalIcon}>
              <KeyRound size={32} color={colors.primary[600]} />
            </View>
            <Text style={styles.modalTitle}>
              {isSettingPasscode
                ? (step === 'confirm' ? 'Confirm Passcode' : 'Create Passcode')
                : 'Enter Passcode'}
            </Text>
            <Text style={styles.modalSubtitle}>
              {isSettingPasscode
                ? (step === 'confirm' ? 'Re-enter your 6-digit passcode' : 'Choose a 6-digit passcode')
                : 'Enter your 6-digit passcode to log in'}
            </Text>

            {/* Passcode dots */}
            <Animated.View style={[styles.dotsRow, { transform: [{ translateX: shakeAnim }] }]}>
              {[0, 1, 2, 3, 4, 5].map(i => (
                <View
                  key={i}
                  style={[
                    styles.dot,
                    i < currentCode.length && styles.dotFilled,
                    passcodeError && styles.dotError,
                  ]}
                />
              ))}
            </Animated.View>

            {passcodeError ? <Text style={styles.errorText}>{passcodeError}</Text> : <View style={{ height: 24 }} />}

            {/* Numpad */}
            <View style={styles.numpad}>
              {['1','2','3','4','5','6','7','8','9','','0','del'].map((key, idx) => (
                <TouchableOpacity
                  key={idx}
                  style={[styles.numKey, key === '' && styles.numKeyEmpty]}
                  onPress={() => {
                    if (key === 'del') handlePasscodeDelete();
                    else if (key !== '') handlePasscodeDigit(key);
                  }}
                  activeOpacity={key === '' ? 1 : 0.6}
                  disabled={key === ''}
                >
                  {key === 'del' ? (
                    <Delete size={24} color={colors.gray[600]} />
                  ) : (
                    <Text style={styles.numKeyText}>{key}</Text>
                  )}
                </TouchableOpacity>
              ))}
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.white },
  scrollContent: { flexGrow: 1, paddingBottom: 40 },

  // Hero area
  heroArea: {
    alignItems: 'center', paddingTop: 80, paddingBottom: 32, paddingHorizontal: spacing.lg,
    backgroundColor: colors.gray[50], borderBottomLeftRadius: 32, borderBottomRightRadius: 32,
  },
  heroTop: { alignItems: 'center' },
  logoIcon: {
    width: 56, height: 56, borderRadius: 16,
    backgroundColor: colors.primary[50], justifyContent: 'center', alignItems: 'center',
    marginBottom: 12, borderWidth: 1, borderColor: colors.primary[100],
  },
  brandName: { fontSize: typography.sizes.lg, fontFamily: typography.fontFamilyBold, color: colors.primary[700], letterSpacing: 0.5 },
  brandSub: { fontSize: typography.sizes.sm, fontFamily: typography.fontFamily, color: colors.gray[500], marginTop: 2 },
  heroTagline: { fontSize: typography.sizes.sm, fontFamily: typography.fontFamily, color: colors.gray[400], marginTop: 8 },

  // Button area — NUHS layout
  buttonArea: { paddingHorizontal: spacing.lg, paddingTop: 32 },

  // 1. Face ID — solid blue
  faceIdBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10,
    backgroundColor: colors.primary[600], borderRadius: 14, minHeight: 54, ...shadows.sm,
  },
  faceIdText: { fontSize: typography.sizes.base, fontFamily: typography.fontFamilySemiBold, color: colors.white },

  // 2. Passcode — outlined blue
  passcodeBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10,
    backgroundColor: colors.white, borderRadius: 14, minHeight: 54, marginTop: 12,
    borderWidth: 1.5, borderColor: colors.primary[400],
  },
  passcodeText: { fontSize: typography.sizes.base, fontFamily: typography.fontFamilySemiBold, color: colors.primary[600] },

  // Divider
  divider: { flexDirection: 'row', alignItems: 'center', marginVertical: 20 },
  dividerLine: { flex: 1, height: 1, backgroundColor: colors.gray[200] },
  dividerText: { fontSize: 14, fontFamily: typography.fontFamily, color: colors.gray[400], marginHorizontal: 16 },

  // 3. Singpass — outlined with logo
  singpassBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 2,
    backgroundColor: colors.white, borderRadius: 14, minHeight: 54,
    borderWidth: 1.5, borderColor: colors.gray[300],
  },
  singpassLabel: { fontSize: typography.sizes.base, fontFamily: typography.fontFamily, color: colors.gray[700] },
  singpassBrand: { fontFamily: typography.fontFamilyBold, color: colors.singpass },

  // Footer — NUHS pattern
  footer: { alignItems: 'center', marginTop: 'auto', paddingTop: 32, paddingBottom: 16 },
  footerPartner: { fontSize: 12, fontFamily: typography.fontFamily, color: colors.gray[400] },
  footerLogos: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6 },
  partnerName: { fontSize: 14, fontFamily: typography.fontFamilySemiBold, color: colors.gray[500] },
  partnerDot: { fontSize: 14, color: colors.gray[300] },
  footerVersion: { fontSize: 11, fontFamily: typography.fontFamily, color: colors.gray[300], marginTop: 8 },

  // ── Passcode Modal ──────────────────────────────────────────────────
  modalContainer: {
    flex: 1, backgroundColor: colors.white,
  },
  modalClose: {
    position: 'absolute', top: 16, right: 16, zIndex: 10,
    width: 40, height: 40, borderRadius: 20,
    backgroundColor: colors.gray[100], justifyContent: 'center', alignItems: 'center',
  },
  modalContent: {
    flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32,
  },
  modalIcon: {
    width: 64, height: 64, borderRadius: 20,
    backgroundColor: colors.primary[50], justifyContent: 'center', alignItems: 'center',
    marginBottom: 20, borderWidth: 1, borderColor: colors.primary[100],
  },
  modalTitle: {
    fontSize: 22, fontFamily: typography.fontFamilyBold, color: colors.gray[900],
    marginBottom: 8,
  },
  modalSubtitle: {
    fontSize: 15, fontFamily: typography.fontFamily, color: colors.gray[500],
    textAlign: 'center', marginBottom: 32,
  },

  // Passcode dots
  dotsRow: { flexDirection: 'row', gap: 14, marginBottom: 8 },
  dot: {
    width: 16, height: 16, borderRadius: 8,
    backgroundColor: colors.gray[200], borderWidth: 2, borderColor: colors.gray[300],
  },
  dotFilled: {
    backgroundColor: colors.primary[600], borderColor: colors.primary[600],
  },
  dotError: {
    backgroundColor: '#EF4444', borderColor: '#EF4444',
  },
  errorText: {
    fontSize: 14, fontFamily: typography.fontFamilySemiBold, color: '#EF4444',
    marginTop: 4, height: 24,
  },

  // Numpad
  numpad: {
    flexDirection: 'row', flexWrap: 'wrap', width: 270,
    justifyContent: 'center', marginTop: 16,
  },
  numKey: {
    width: 72, height: 72, borderRadius: 36,
    justifyContent: 'center', alignItems: 'center', margin: 8,
    backgroundColor: colors.gray[50],
  },
  numKeyEmpty: { backgroundColor: 'transparent' },
  numKeyText: {
    fontSize: 28, fontFamily: typography.fontFamilySemiBold, color: colors.gray[800],
  },
});
