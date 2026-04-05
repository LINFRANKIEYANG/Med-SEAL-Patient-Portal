import { useState, useRef, useEffect } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Alert, ScrollView, TextInput, Animated, Modal } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Heart, KeyRound, X, Delete, ShieldCheck } from 'lucide-react-native';
import { useAuth } from '../lib/auth';
import { colors, typography, spacing, shadows, APP_NAME, APP_VERSION } from '../lib/theme';
import { openPrivacyStatement, openTermsOfUse, openContactSupport } from '../lib/support-links';
import { FaceIdIcon } from '../components/FaceIdIcon';

export default function LoginScreen() {
  const { t, i18n } = useTranslation();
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
      if (!passcodeSet) {
        Alert.alert(
          t('login.alertSetPasscodeTitle'),
          t('login.alertSetPasscodeMessage'),
          [
            { text: t('login.notNow'), style: 'cancel', onPress: () => router.replace('/(tabs)') },
            { text: t('login.setPasscode'), onPress: () => { setIsSettingPasscode(true); setShowPasscodeModal(true); } },
          ]
        );
      } else {
        router.replace('/(tabs)');
      }
    } else {
      Alert.alert(t('login.loginFailedTitle'), result.error || t('login.loginFailedMessage'));
    }
  };

  const handleFaceId = async () => {
    if (!hasPreviousSession) {
      Alert.alert(biometricTypeName, t('login.biometricSetupPrompt', { biometric: biometricTypeName }));
      return;
    }
    if (!biometricAvailable) {
      Alert.alert(biometricTypeName, t('login.biometricUnavailable', { biometric: biometricTypeName }));
      return;
    }
    const result = await loginWithBiometric();
    if (result.ok) {
      router.replace('/(tabs)');
    } else if (result.error && !result.error.includes('failed')) {
      // User cancelled — do nothing
    }
  };

  const handlePasscodePress = () => {
    if (!hasPreviousSession) {
      Alert.alert(t('login.setPasscode'), t('login.passcodeLoginFirst'));
      return;
    }
    setIsSettingPasscode(!passcodeSet);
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
          Alert.alert(t('login.passcodeSavedTitle'), t('login.passcodeSavedMessage'));
          router.replace('/(tabs)');
        } else {
          setPasscodeError(t('login.passcodeMismatch'));
          shakePasscode();
          setTimeout(() => { setConfirmPasscode(''); setPasscodeError(''); }, 1000);
        }
      }
    } else {
      setPasscode(newCode);
      if (newCode.length === 6) {
        if (isSettingPasscode) {
          setStep('confirm');
          setPasscodeError('');
        } else {
          const result = await loginWithPasscode(newCode);
          if (result.ok) {
            setShowPasscodeModal(false);
            router.replace('/(tabs)');
          } else {
            setPasscodeError(t('login.incorrectPasscode'));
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
    <View style={s.screen}>
      <ScrollView contentContainerStyle={s.scrollContent} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>

        {/* Hero / Branding */}
        <View style={s.heroArea}>
          <View style={s.logoIcon}>
            <Heart size={28} color={colors.primary[600]} strokeWidth={2.5} />
          </View>
          <Text style={s.brandName}>{APP_NAME}</Text>
          <Text style={s.brandSub}>{t('login.brandSub')}</Text>
          <Text style={s.tagline}>{t('login.tagline')}</Text>
        </View>

        {/* Login Buttons */}
        <View style={s.buttonArea}>

          <TouchableOpacity
            style={s.faceIdBtn}
            onPress={handleFaceId}
            activeOpacity={0.8}
            accessibilityLabel={t('login.logInWithBiometric', { biometric: biometricTypeName })}
            accessibilityRole="button"
          >
            <FaceIdIcon size={22} color={colors.white} />
            <Text style={s.faceIdText}>{t('login.logInWithBiometric', { biometric: biometricTypeName })}</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={s.passcodeBtn}
            onPress={handlePasscodePress}
            activeOpacity={0.7}
            accessibilityLabel={passcodeSet ? t('login.logInWithPasscode') : t('login.setUpPasscode')}
            accessibilityRole="button"
          >
            <KeyRound size={18} color={colors.primary[600]} />
            <Text style={s.passcodeText}>
              {passcodeSet ? t('login.logInWithPasscode') : t('login.setUpPasscode')}
            </Text>
          </TouchableOpacity>

          <View style={s.divider}>
            <View style={s.dividerLine} />
            <Text style={s.dividerText}>{t('common.or')}</Text>
            <View style={s.dividerLine} />
          </View>

          <TouchableOpacity
            style={s.singpassBtn}
            onPress={handleSingpass}
            disabled={singpassLoading}
            activeOpacity={0.7}
            accessibilityLabel={t('login.a11ySingpass')}
            accessibilityRole="button"
            accessibilityState={{ busy: singpassLoading }}
          >
            {singpassLoading ? (
              <Text style={s.singpassLabel}>{t('login.connecting')}</Text>
            ) : i18n.language === 'zh-CN' ? (
              <Text style={s.singpassLabel}>{t('login.logInWithSingpass')}</Text>
            ) : (
              <Text style={s.singpassLabel}>
                {t('login.logInWithSingpassStart')}
                <Text style={s.singpassBrand}>{t('login.singpassBrand')}</Text>
              </Text>
            )}
          </TouchableOpacity>
        </View>

        {/* Footer */}
        <View style={s.footer}>
          <View style={s.trustRow}>
            <ShieldCheck size={14} color={colors.gray[400]} />
            <Text style={s.trustText}>{t('legal.serviceDisclaimer')}</Text>
          </View>
          <View style={s.partnerRow}>
            <Text style={s.partnerLabel}>{t('login.partnerLabel')}</Text>
            <View style={s.partnerLogos}>
              <Text style={s.partnerName}>NUS</Text>
              <Text style={s.partnerDot}>·</Text>
              <Text style={s.partnerName}>Synapxe</Text>
              <Text style={s.partnerDot}>·</Text>
              <Text style={s.partnerName}>IMDA</Text>
            </View>
          </View>
          <View style={{ flexDirection: 'row', gap: spacing.md, marginTop: spacing.sm }}>
            <TouchableOpacity accessibilityRole="link" hitSlop={8} onPress={() => { void openPrivacyStatement(); }} accessibilityLabel={t('login.a11yPrivacy')}>
              <Text style={s.footerLink}>{t('login.privacyLink')}</Text>
            </TouchableOpacity>
            <TouchableOpacity accessibilityRole="link" hitSlop={8} onPress={() => { void openTermsOfUse(); }} accessibilityLabel={t('login.a11yTerms')}>
              <Text style={s.footerLink}>{t('login.termsLink')}</Text>
            </TouchableOpacity>
            <TouchableOpacity accessibilityRole="link" hitSlop={8} onPress={openContactSupport} accessibilityLabel={t('login.a11yHelp')}>
              <Text style={s.footerLink}>{t('login.helpLink')}</Text>
            </TouchableOpacity>
          </View>
          <Text style={s.versionText}>v{APP_VERSION}</Text>
        </View>
      </ScrollView>

      {/* Passcode Modal */}
      <Modal visible={showPasscodeModal} animationType="slide" presentationStyle="pageSheet">
        <View style={s.modalContainer}>
          <TouchableOpacity
            style={s.modalClose}
            onPress={() => setShowPasscodeModal(false)}
            accessibilityLabel={t('login.modalCloseA11y')}
            accessibilityRole="button"
          >
            <X size={24} color={colors.gray[500]} />
          </TouchableOpacity>
          <View style={s.modalContent}>
            <View style={s.modalIcon}>
              <KeyRound size={32} color={colors.primary[600]} />
            </View>
            <Text style={s.modalTitle}>
              {isSettingPasscode
                ? (step === 'confirm' ? t('login.modalTitleConfirm') : t('login.modalTitleCreate'))
                : t('login.modalTitleEnter')}
            </Text>
            <Text style={s.modalSubtitle}>
              {isSettingPasscode
                ? (step === 'confirm' ? t('login.modalSubtitleConfirm') : t('login.modalSubtitleCreate'))
                : t('login.modalSubtitleEnter')}
            </Text>

            <Animated.View style={[s.dotsRow, { transform: [{ translateX: shakeAnim }] }]}>
              {[0, 1, 2, 3, 4, 5].map(i => (
                <View
                  key={i}
                  style={[
                    s.dot,
                    i < currentCode.length && s.dotFilled,
                    !!passcodeError && s.dotError,
                  ]}
                  accessibilityLabel={i < currentCode.length ? t('login.dotEntered') : t('login.dotEmpty')}
                />
              ))}
            </Animated.View>

            {passcodeError ? (
              <Text style={s.errorText} accessibilityLiveRegion="assertive">{passcodeError}</Text>
            ) : (
              <View style={{ height: 24 }} />
            )}

            <View style={s.numpad} accessibilityLabel={t('login.numpadA11y')}>
              {['1','2','3','4','5','6','7','8','9','','0','del'].map((key, idx) => (
                <TouchableOpacity
                  key={idx}
                  style={[s.numKey, key === '' && s.numKeyEmpty]}
                  onPress={() => {
                    if (key === 'del') handlePasscodeDelete();
                    else if (key !== '') handlePasscodeDigit(key);
                  }}
                  activeOpacity={key === '' ? 1 : 0.6}
                  disabled={key === ''}
                  accessibilityLabel={key === 'del' ? t('login.deleteDigit') : key === '' ? undefined : t('login.digit', { n: key })}
                  accessibilityRole={key === '' ? undefined : 'button'}
                >
                  {key === 'del' ? (
                    <Delete size={24} color={colors.gray[600]} />
                  ) : (
                    <Text style={s.numKeyText}>{key}</Text>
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

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.white },
  scrollContent: { flexGrow: 1, paddingBottom: 40 },

  heroArea: {
    alignItems: 'center',
    paddingTop: 80,
    paddingBottom: 32,
    paddingHorizontal: spacing.lg,
    backgroundColor: colors.gray[50],
    borderBottomLeftRadius: 32,
    borderBottomRightRadius: 32,
  },
  logoIcon: {
    width: 56, height: 56, borderRadius: 16,
    backgroundColor: colors.primary[50],
    justifyContent: 'center', alignItems: 'center',
    marginBottom: 12,
    borderWidth: 1, borderColor: colors.primary[100],
  },
  brandName: { fontSize: 20, fontFamily: typography.fontFamilyBold, color: colors.primary[700], letterSpacing: 0.5 },
  brandSub: { fontSize: 14, fontFamily: typography.fontFamily, color: colors.textSecondary, marginTop: 2 },
  tagline: { fontSize: 14, fontFamily: typography.fontFamily, color: colors.textMuted, marginTop: 8 },

  buttonArea: { paddingHorizontal: spacing.lg, paddingTop: 32 },

  faceIdBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10,
    backgroundColor: colors.primary[600], borderRadius: 14, minHeight: 56, ...shadows.sm,
  },
  faceIdText: { fontSize: 16, fontFamily: typography.fontFamilySemiBold, color: colors.white },

  passcodeBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10,
    backgroundColor: colors.white, borderRadius: 14, minHeight: 56, marginTop: 12,
    borderWidth: 1.5, borderColor: colors.primary[400],
  },
  passcodeText: { fontSize: 16, fontFamily: typography.fontFamilySemiBold, color: colors.primary[600] },

  divider: { flexDirection: 'row', alignItems: 'center', marginVertical: 20 },
  dividerLine: { flex: 1, height: 1, backgroundColor: colors.gray[200] },
  dividerText: { fontSize: 14, fontFamily: typography.fontFamily, color: colors.textMuted, marginHorizontal: 16 },

  singpassBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 2,
    backgroundColor: colors.white, borderRadius: 14, minHeight: 56,
    borderWidth: 1.5, borderColor: colors.gray[300],
  },
  singpassLabel: { fontSize: 16, fontFamily: typography.fontFamily, color: colors.textSecondary },
  singpassBrand: { fontFamily: typography.fontFamilyBold, color: colors.singpass },

  footer: { alignItems: 'center', marginTop: 'auto', paddingTop: 32, paddingBottom: 16, paddingHorizontal: spacing.lg },
  trustRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: spacing.md },
  trustText: { fontSize: 12, fontFamily: typography.fontFamily, color: colors.textMuted, flex: 1, textAlign: 'center' },
  partnerRow: { alignItems: 'center' },
  partnerLabel: { fontSize: 12, fontFamily: typography.fontFamily, color: colors.textMuted },
  partnerLogos: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 },
  partnerName: { fontSize: 14, fontFamily: typography.fontFamilySemiBold, color: colors.gray[500] },
  partnerDot: { fontSize: 14, color: colors.gray[300] },
  footerLink: { fontSize: 12, fontFamily: typography.fontFamilySemiBold, color: colors.primary[600] },
  versionText: { fontSize: 11, fontFamily: typography.fontFamily, color: colors.gray[300], marginTop: spacing.sm },

  // Passcode modal
  modalContainer: { flex: 1, backgroundColor: colors.white },
  modalClose: {
    position: 'absolute', top: 16, right: 16, zIndex: 10,
    width: 44, height: 44, borderRadius: 22,
    backgroundColor: colors.gray[100], justifyContent: 'center', alignItems: 'center',
  },
  modalContent: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32 },
  modalIcon: {
    width: 64, height: 64, borderRadius: 20,
    backgroundColor: colors.primary[50], justifyContent: 'center', alignItems: 'center',
    marginBottom: 20, borderWidth: 1, borderColor: colors.primary[100],
  },
  modalTitle: { fontSize: 22, fontFamily: typography.fontFamilyBold, color: colors.textPrimary, marginBottom: 8 },
  modalSubtitle: { fontSize: 15, fontFamily: typography.fontFamily, color: colors.textSecondary, textAlign: 'center', marginBottom: 32 },
  dotsRow: { flexDirection: 'row', gap: 14, marginBottom: 8 },
  dot: {
    width: 16, height: 16, borderRadius: 8,
    backgroundColor: colors.gray[200], borderWidth: 2, borderColor: colors.gray[300],
  },
  dotFilled: { backgroundColor: colors.primary[600], borderColor: colors.primary[600] },
  dotError: { backgroundColor: colors.danger, borderColor: colors.danger },
  errorText: {
    fontSize: 14, fontFamily: typography.fontFamilySemiBold, color: colors.danger,
    marginTop: 4, height: 24, textAlign: 'center',
  },
  numpad: { flexDirection: 'row', flexWrap: 'wrap', width: 270, justifyContent: 'center', marginTop: 16 },
  numKey: {
    width: 72, height: 72, borderRadius: 36,
    justifyContent: 'center', alignItems: 'center', margin: 8,
    backgroundColor: colors.gray[50],
  },
  numKeyEmpty: { backgroundColor: 'transparent' },
  numKeyText: { fontSize: 28, fontFamily: typography.fontFamilySemiBold, color: colors.textPrimary },
});
