import React from 'react';
import { useTranslation } from 'react-i18next';
import {
  View, Text, TouchableOpacity, StyleSheet, ActivityIndicator,
  ViewStyle, TextStyle, ScrollView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  ChevronLeft, ChevronRight, AlertTriangle, RefreshCw, Inbox,
  CheckCircle, Info, HelpCircle, ExternalLink, ShieldCheck,
} from 'lucide-react-native';
import { router } from 'expo-router';
import { colors, spacing, radius, shadows, typography, touchTargets } from '../../lib/theme';
import { openPrivacyStatement, openTermsOfUse, openReportIssue, openContactSupport } from '../../lib/support-links';

// ─── ScreenContainer ─────────────────────────────────────────────
interface ScreenContainerProps {
  children: React.ReactNode;
  edges?: ('top' | 'bottom' | 'left' | 'right')[];
  style?: ViewStyle;
  bg?: string;
}
export function ScreenContainer({ children, edges = ['top'], style, bg }: ScreenContainerProps) {
  return (
    <SafeAreaView
      style={[{ flex: 1, backgroundColor: bg || colors.surfaceMuted }, style]}
      edges={edges}
    >
      {children}
    </SafeAreaView>
  );
}

// ─── PageHeader ──────────────────────────────────────────────────
interface PageHeaderProps {
  title: string;
  showBack?: boolean;
  onBack?: () => void;
  rightAction?: React.ReactNode;
}
export function PageHeader({ title, showBack, onBack, rightAction }: PageHeaderProps) {
  return (
    <View style={headerStyles.bar}>
      {showBack ? (
        <TouchableOpacity
          style={headerStyles.backBtn}
          onPress={onBack || (() => router.back())}
          accessibilityLabel="Go back"
          accessibilityRole="button"
          hitSlop={8}
        >
          <ChevronLeft size={24} color={colors.textPrimary} />
        </TouchableOpacity>
      ) : (
        <View style={{ width: 48 }} />
      )}
      <Text style={headerStyles.title} accessibilityRole="header" numberOfLines={1}>
        {title}
      </Text>
      <View style={{ width: 48, alignItems: 'flex-end' }}>
        {rightAction || null}
      </View>
    </View>
  );
}
const headerStyles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    backgroundColor: colors.surfaceDefault,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderSubtle,
    minHeight: 56,
  },
  backBtn: {
    width: 48,
    height: 48,
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: -spacing.sm,
  },
  title: {
    flex: 1,
    textAlign: 'center',
    fontSize: 18,
    fontFamily: typography.fontFamilyBold,
    color: colors.textPrimary,
  },
});

// ─── SectionHeader ───────────────────────────────────────────────
interface SectionHeaderProps {
  title: string;
  actionLabel?: string;
  onAction?: () => void;
  style?: ViewStyle;
}
export function SectionHeader({ title, actionLabel, onAction, style }: SectionHeaderProps) {
  return (
    <View style={[sectionStyles.row, style]}>
      <Text style={sectionStyles.label}>{title}</Text>
      {actionLabel && onAction && (
        <TouchableOpacity onPress={onAction} hitSlop={8} accessibilityRole="button">
          <Text style={sectionStyles.action}>{actionLabel}</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}
const sectionStyles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.sm,
    marginTop: spacing.md,
  },
  label: {
    ...typography.styles.sectionTitle,
  } as TextStyle,
  action: {
    fontSize: 13,
    fontFamily: typography.fontFamilySemiBold,
    color: colors.primary[600],
  },
});

// ─── Card ────────────────────────────────────────────────────────
interface CardProps {
  children: React.ReactNode;
  style?: ViewStyle;
  onPress?: () => void;
  accessibilityLabel?: string;
}
export function Card({ children, style, onPress, accessibilityLabel }: CardProps) {
  const cardStyle = [cardStyles.base, style];
  if (onPress) {
    return (
      <TouchableOpacity
        style={cardStyle}
        onPress={onPress}
        activeOpacity={0.7}
        accessibilityLabel={accessibilityLabel}
        accessibilityRole="button"
      >
        {children}
      </TouchableOpacity>
    );
  }
  return <View style={cardStyle} accessibilityLabel={accessibilityLabel}>{children}</View>;
}
const cardStyles = StyleSheet.create({
  base: {
    backgroundColor: colors.surfaceDefault,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    ...shadows.sm,
  },
});

// ─── PrimaryButton ───────────────────────────────────────────────
interface ButtonProps {
  label: string;
  onPress: () => void;
  icon?: React.ReactNode;
  disabled?: boolean;
  loading?: boolean;
  style?: ViewStyle;
  accessibilityHint?: string;
}
export function PrimaryButton({ label, onPress, icon, disabled, loading, style, accessibilityHint }: ButtonProps) {
  return (
    <TouchableOpacity
      style={[btnStyles.primary, disabled && btnStyles.disabled, style]}
      onPress={onPress}
      disabled={disabled || loading}
      activeOpacity={0.8}
      accessibilityLabel={label}
      accessibilityRole="button"
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled }}
    >
      {loading ? (
        <ActivityIndicator size="small" color={colors.textInverse} />
      ) : (
        <>
          {icon}
          <Text style={[btnStyles.primaryText, disabled && { color: colors.disabledText }]}>{label}</Text>
        </>
      )}
    </TouchableOpacity>
  );
}

export function SecondaryButton({ label, onPress, icon, disabled, loading, style, accessibilityHint }: ButtonProps) {
  return (
    <TouchableOpacity
      style={[btnStyles.secondary, disabled && btnStyles.disabledOutline, style]}
      onPress={onPress}
      disabled={disabled || loading}
      activeOpacity={0.7}
      accessibilityLabel={label}
      accessibilityRole="button"
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled }}
    >
      {loading ? (
        <ActivityIndicator size="small" color={colors.primary[600]} />
      ) : (
        <>
          {icon}
          <Text style={[btnStyles.secondaryText, disabled && { color: colors.disabledText }]}>{label}</Text>
        </>
      )}
    </TouchableOpacity>
  );
}

export function TertiaryButton({ label, onPress, icon, disabled, style }: Omit<ButtonProps, 'loading'>) {
  return (
    <TouchableOpacity
      style={[btnStyles.tertiary, style]}
      onPress={onPress}
      disabled={disabled}
      activeOpacity={0.6}
      accessibilityLabel={label}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
    >
      {icon}
      <Text style={[btnStyles.tertiaryText, disabled && { color: colors.disabledText }]}>{label}</Text>
    </TouchableOpacity>
  );
}

const btnStyles = StyleSheet.create({
  primary: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: colors.primary[600],
    borderRadius: radius.md,
    minHeight: touchTargets.primary,
    paddingHorizontal: spacing.lg,
    ...shadows.sm,
  },
  primaryText: {
    ...typography.styles.buttonLabel,
    color: colors.textInverse,
  } as TextStyle,
  secondary: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: colors.surfaceDefault,
    borderRadius: radius.md,
    minHeight: touchTargets.primary,
    paddingHorizontal: spacing.lg,
    borderWidth: 1.5,
    borderColor: colors.primary[400],
  },
  secondaryText: {
    ...typography.styles.buttonLabel,
    color: colors.primary[600],
  } as TextStyle,
  tertiary: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: touchTargets.min,
    paddingHorizontal: spacing.md,
  },
  tertiaryText: {
    fontSize: 14,
    fontFamily: typography.fontFamilySemiBold,
    color: colors.primary[600],
  },
  disabled: {
    backgroundColor: colors.disabled,
  },
  disabledOutline: {
    borderColor: colors.disabled,
  },
});

// ─── StatusBadge ─────────────────────────────────────────────────
interface StatusBadgeProps {
  label: string;
  variant: 'success' | 'warning' | 'danger' | 'info' | 'neutral';
  icon?: React.ReactNode;
}
const badgeColors = {
  success: { bg: colors.successBg, text: colors.success, border: colors.successBorder },
  warning: { bg: colors.warningBg, text: colors.warning, border: colors.warningBorder },
  danger: { bg: colors.dangerBg, text: colors.danger, border: colors.dangerBorder },
  info: { bg: colors.infoBg, text: colors.info, border: colors.infoBorder },
  neutral: { bg: colors.gray[100], text: colors.gray[600], border: colors.gray[200] },
};
export function StatusBadge({ label, variant, icon }: StatusBadgeProps) {
  const c = badgeColors[variant];
  return (
    <View
      style={[badgeStyle.base, { backgroundColor: c.bg, borderColor: c.border }]}
      accessibilityLabel={label}
    >
      {icon}
      <Text style={[badgeStyle.text, { color: c.text }]}>{label}</Text>
    </View>
  );
}
const badgeStyle = StyleSheet.create({
  base: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
  },
  text: {
    ...typography.styles.statusLabel,
  } as TextStyle,
});

// ─── EmptyState ──────────────────────────────────────────────────
interface EmptyStateProps {
  icon?: React.ReactNode;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}
export function EmptyState({ icon, title, description, actionLabel, onAction }: EmptyStateProps) {
  return (
    <View style={stateStyles.container} accessibilityLabel={`${title}. ${description}`}>
      <View style={stateStyles.iconWrap}>
        {icon || <Inbox size={32} color={colors.gray[300]} />}
      </View>
      <Text style={stateStyles.title}>{title}</Text>
      <Text style={stateStyles.description}>{description}</Text>
      {actionLabel && onAction && (
        <SecondaryButton label={actionLabel} onPress={onAction} style={{ marginTop: spacing.md }} />
      )}
    </View>
  );
}

// ─── ErrorState ──────────────────────────────────────────────────
interface ErrorStateProps {
  title?: string;
  description?: string;
  onRetry?: () => void;
  retryLabel?: string;
}
export function ErrorState({
  title,
  description,
  onRetry,
  retryLabel,
}: ErrorStateProps) {
  const { t } = useTranslation();
  const resolvedTitle = title ?? t('components.errorTitle');
  const resolvedDescription = description ?? t('components.errorDescription');
  const resolvedRetry = retryLabel ?? t('common.tryAgain');
  return (
    <View style={stateStyles.container} accessibilityLabel={`Error: ${resolvedTitle}. ${resolvedDescription}`}>
      <View style={[stateStyles.iconWrap, { backgroundColor: colors.dangerBg }]}>
        <AlertTriangle size={32} color={colors.danger} />
      </View>
      <Text style={stateStyles.title}>{resolvedTitle}</Text>
      <Text style={stateStyles.description}>{resolvedDescription}</Text>
      {onRetry && (
        <SecondaryButton
          label={resolvedRetry}
          onPress={onRetry}
          icon={<RefreshCw size={14} color={colors.primary[600]} />}
          style={{ marginTop: spacing.md }}
        />
      )}
    </View>
  );
}

// ─── LoadingState ────────────────────────────────────────────────
interface LoadingStateProps {
  message?: string;
}
export function LoadingState({ message }: LoadingStateProps) {
  const { t } = useTranslation();
  const msg = message ?? t('components.loadingDefault');
  return (
    <View style={stateStyles.container} accessibilityLabel={msg}>
      <ActivityIndicator size="large" color={colors.primary[500]} />
      <Text style={[stateStyles.description, { marginTop: spacing.md }]}>{msg}</Text>
    </View>
  );
}

// ─── SuccessState ────────────────────────────────────────────────
interface SuccessStateProps {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}
export function SuccessState({ title, description, actionLabel, onAction }: SuccessStateProps) {
  return (
    <View style={stateStyles.container} accessibilityLabel={`${title}. ${description}`}>
      <View style={[stateStyles.iconWrap, { backgroundColor: colors.successBg }]}>
        <CheckCircle size={32} color={colors.success} />
      </View>
      <Text style={stateStyles.title}>{title}</Text>
      <Text style={stateStyles.description}>{description}</Text>
      {actionLabel && onAction && (
        <PrimaryButton label={actionLabel} onPress={onAction} style={{ marginTop: spacing.md }} />
      )}
    </View>
  );
}

const stateStyles = StyleSheet.create({
  container: {
    alignItems: 'center',
    paddingVertical: spacing.xxxl,
    paddingHorizontal: spacing.lg,
  },
  iconWrap: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: colors.gray[100],
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  title: {
    fontSize: 17,
    fontFamily: typography.fontFamilyBold,
    color: colors.textPrimary,
    marginBottom: spacing.sm,
    textAlign: 'center',
  },
  description: {
    fontSize: 14,
    fontFamily: typography.fontFamily,
    color: colors.textSecondary,
    textAlign: 'center',
    lineHeight: 21,
    maxWidth: 300,
  },
});

// ─── NoticeBanner ────────────────────────────────────────────────
interface NoticeBannerProps {
  variant: 'info' | 'warning' | 'success' | 'danger';
  title?: string;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
  onDismiss?: () => void;
}
export function NoticeBanner({ variant, title, message, actionLabel, onAction }: NoticeBannerProps) {
  const c = badgeColors[variant];
  const icons = {
    info: <Info size={18} color={c.text} />,
    warning: <AlertTriangle size={18} color={c.text} />,
    success: <CheckCircle size={18} color={c.text} />,
    danger: <AlertTriangle size={18} color={c.text} />,
  };
  return (
    <View style={[bannerStyles.base, { backgroundColor: c.bg, borderColor: c.border }]}>
      {icons[variant]}
      <View style={{ flex: 1 }}>
        {title && <Text style={[bannerStyles.title, { color: c.text }]}>{title}</Text>}
        <Text style={[bannerStyles.message, { color: c.text }]}>{message}</Text>
      </View>
      {actionLabel && onAction && (
        <TouchableOpacity onPress={onAction} hitSlop={8} accessibilityRole="button">
          <Text style={[bannerStyles.action, { color: c.text }]}>{actionLabel}</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}
const bannerStyles = StyleSheet.create({
  base: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
  },
  title: {
    fontSize: 14,
    fontFamily: typography.fontFamilySemiBold,
    marginBottom: 2,
  },
  message: {
    fontSize: 13,
    fontFamily: typography.fontFamily,
    lineHeight: 18,
  },
  action: {
    fontSize: 13,
    fontFamily: typography.fontFamilySemiBold,
    textDecorationLine: 'underline',
  },
});

// ─── ListItemRow ─────────────────────────────────────────────────
interface ListItemRowProps {
  icon?: React.ReactNode;
  iconBg?: string;
  label: string;
  description?: string;
  onPress?: () => void;
  rightContent?: React.ReactNode;
  showChevron?: boolean;
  isLast?: boolean;
  accessibilityLabel?: string;
  accessibilityHint?: string;
}
export function ListItemRow({
  icon, iconBg, label, description, onPress, rightContent, showChevron = true, isLast, accessibilityLabel, accessibilityHint,
}: ListItemRowProps) {
  return (
    <TouchableOpacity
      style={[listStyles.row, !isLast && listStyles.border]}
      onPress={onPress}
      activeOpacity={onPress ? 0.6 : 1}
      disabled={!onPress}
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={accessibilityHint}
      accessibilityRole={onPress ? 'button' : 'text'}
    >
      {icon && (
        <View style={[listStyles.iconBox, iconBg ? { backgroundColor: iconBg } : {}]}>
          {icon}
        </View>
      )}
      <View style={{ flex: 1 }}>
        <Text style={listStyles.label}>{label}</Text>
        {description && <Text style={listStyles.desc}>{description}</Text>}
      </View>
      {rightContent}
      {showChevron && onPress && <ChevronRight size={16} color={colors.gray[300]} />}
    </TouchableOpacity>
  );
}
const listStyles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingVertical: 14,
    gap: 12,
    minHeight: touchTargets.primary,
  },
  border: {
    borderBottomWidth: 1,
    borderBottomColor: colors.gray[100],
  },
  iconBox: {
    width: 36,
    height: 36,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: colors.gray[100],
  },
  label: {
    fontSize: 15,
    fontFamily: typography.fontFamily,
    color: colors.textPrimary,
  },
  desc: {
    fontSize: 13,
    fontFamily: typography.fontFamily,
    color: colors.textMuted,
    marginTop: 1,
  },
});

// ─── SupportCard ─────────────────────────────────────────────────
interface SupportCardProps {
  style?: ViewStyle;
}
export function SupportCard({ style }: SupportCardProps) {
  const { t } = useTranslation();
  return (
    <Card style={{ padding: spacing.lg, ...style }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: spacing.sm }}>
        <View style={[listStyles.iconBox, { backgroundColor: colors.primary[50] }]}>
          <HelpCircle size={18} color={colors.primary[600]} />
        </View>
        <Text style={{ fontSize: 15, fontFamily: typography.fontFamilySemiBold, color: colors.textPrimary }}>
          {t('components.needHelp')}
        </Text>
      </View>
      <Text style={{ fontSize: 13, fontFamily: typography.fontFamily, color: colors.textSecondary, lineHeight: 19, marginBottom: spacing.md }}>
        {t('components.supportBody')}
      </Text>
      <TertiaryButton
        label={t('components.contactSupport')}
        onPress={() => { openContactSupport(); }}
        icon={<ExternalLink size={14} color={colors.primary[600]} />}
      />
    </Card>
  );
}

// ─── ServiceIdentityBlock ────────────────────────────────────────
export function ServiceIdentityBlock({ compact }: { compact?: boolean }) {
  const { t } = useTranslation();
  return (
    <View style={{ alignItems: 'center', paddingVertical: compact ? spacing.md : spacing.lg }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4 }}>
        <ShieldCheck size={14} color={colors.gray[400]} />
        <Text style={{ fontSize: 12, fontFamily: typography.fontFamily, color: colors.gray[400] }}>
          {t('components.officialPrototype')}
        </Text>
      </View>
      {!compact && (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginTop: spacing.sm, flexWrap: 'wrap', justifyContent: 'center' }}>
          <TouchableOpacity accessibilityRole="link" hitSlop={8} onPress={() => { void openPrivacyStatement(); }} accessibilityLabel={t('components.a11yPrivacy')}>
            <Text style={footerLink}>{t('components.privacy')}</Text>
          </TouchableOpacity>
          <Text style={{ color: colors.gray[300] }}>·</Text>
          <TouchableOpacity accessibilityRole="link" hitSlop={8} onPress={() => { void openTermsOfUse(); }} accessibilityLabel={t('components.a11yTerms')}>
            <Text style={footerLink}>{t('components.terms')}</Text>
          </TouchableOpacity>
          <Text style={{ color: colors.gray[300] }}>·</Text>
          <TouchableOpacity accessibilityRole="link" hitSlop={8} onPress={openReportIssue} accessibilityLabel={t('components.a11yReportIssue')}>
            <Text style={footerLink}>{t('components.reportIssue')}</Text>
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
}
const footerLink: TextStyle = {
  fontSize: 12,
  fontFamily: typography.fontFamilySemiBold,
  color: colors.primary[600],
};

// ─── HelpFooter ──────────────────────────────────────────────────
export function HelpFooter() {
  const { t } = useTranslation();
  return (
    <TouchableOpacity
      style={helpFooterStyles.row}
      onPress={() => { openContactSupport(); }}
      activeOpacity={0.6}
      accessibilityLabel={t('components.a11yHelpFooter')}
      accessibilityRole="button"
    >
      <HelpCircle size={16} color={colors.primary[600]} />
      <Text style={helpFooterStyles.text}>{t('components.helpFooter')}</Text>
      <ExternalLink size={12} color={colors.primary[600]} />
    </TouchableOpacity>
  );
}
const helpFooterStyles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: spacing.md,
    marginTop: spacing.sm,
  },
  text: {
    fontSize: 13,
    fontFamily: typography.fontFamilySemiBold,
    color: colors.primary[600],
  },
});

// ─── InfoRow ─────────────────────────────────────────────────────
interface InfoRowProps {
  label: string;
  value: string;
  valueColor?: string;
}
export function InfoRow({ label, value, valueColor }: InfoRowProps) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 10 }}>
      <Text style={{ fontSize: 14, fontFamily: typography.fontFamily, color: colors.textSecondary }}>{label}</Text>
      <Text style={{ fontSize: 14, fontFamily: typography.fontFamilySemiBold, color: valueColor || colors.textPrimary }}>{value}</Text>
    </View>
  );
}
