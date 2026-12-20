import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Pressable,
  StyleSheet,
  TextInput,
  View,
  type NativeSyntheticEvent,
  type StyleProp,
  type TargetedEvent,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';

import { ChevronDown, Eye, EyeOff } from '@/components/icons';
import { colors, fonts, radius } from '@/theme';
import { AppText } from '@/components/ui/AppText';
import { ScalePressable } from '@/components/ui/Motion';

/** `true` only colours the border; a string also shows the message under the field. */
type FieldErrorValue = boolean | string | undefined;

interface FieldProps extends TextInputProps {
  label?: string;
  containerStyle?: StyleProp<ViewStyle>;
  multiline?: boolean;
  right?: ReactNode;
  error?: FieldErrorValue;
  /** Shows the red asterisk; pass the same flag the validation uses. */
  required?: boolean;
}

/** The one required-field label for the app (mirrors the web Label). */
export function FieldLabel({ children, required }: { children: ReactNode; required?: boolean }) {
  // Older labels end their text with "*": render that as the red mark too.
  const text = typeof children === 'string' ? children.trimEnd() : null;
  const starred = text?.endsWith('*') ?? false;
  return (
    <AppText variant="label" style={styles.label}>
      {starred && text ? text.slice(0, -1).trimEnd() : children}
      {starred || required ? <AppText style={styles.required}> *</AppText> : null}
    </AppText>
  );
}

/** Inline, specific message under a field; read out by screen readers. */
export function FieldError({ error }: { error: FieldErrorValue }) {
  const { t } = useTranslation();
  if (typeof error !== 'string' || !error) return null;
  return (
    <AppText accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.error}>
      {t(error)}
    </AppText>
  );
}

export function TextField({
  label,
  containerStyle,
  multiline,
  right,
  error,
  required,
  style,
  secureTextEntry,
  onFocus,
  onBlur,
  ...rest
}: FieldProps) {
  const { t } = useTranslation();
  const [focused, setFocused] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const canTogglePassword = Boolean(secureTextEntry && !right);

  const handleFocus = (e: NativeSyntheticEvent<TargetedEvent>) => {
    setFocused(true);
    onFocus?.(e);
  };
  const handleBlur = (e: NativeSyntheticEvent<TargetedEvent>) => {
    setFocused(false);
    onBlur?.(e);
  };

  return (
    <View style={containerStyle}>
      {label ? <FieldLabel required={required}>{label}</FieldLabel> : null}
      <View
        style={[
          styles.box,
          multiline && styles.multiline,
          focused && !error && styles.boxFocused,
          error ? styles.boxError : null,
        ]}>
        <TextInput
          placeholderTextColor={colors.textPlaceholder}
          multiline={multiline}
          textAlignVertical={multiline ? 'top' : 'center'}
          secureTextEntry={secureTextEntry ? !revealed : false}
          onFocus={handleFocus}
          onBlur={handleBlur}
          style={[styles.input, multiline && { height: 96, paddingTop: 14 }, style]}
          accessibilityLabel={rest.accessibilityLabel ?? label}
          aria-required={required}
          aria-invalid={Boolean(error)}
          {...rest}
        />
        {right ??
          (canTogglePassword ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={revealed ? t('Hide password') : t('Show password')}
              hitSlop={10}
              onPress={() => setRevealed((v) => !v)}
              style={styles.eyeBtn}>
              {revealed ? (
                <EyeOff size={18} color={colors.textSecondary} />
              ) : (
                <Eye size={18} color={colors.textSecondary} />
              )}
            </Pressable>
          ) : null)}
      </View>
      <FieldError error={error} />
    </View>
  );
}

interface SelectProps {
  label?: string;
  value: string;
  placeholder?: string;
  onPress: () => void;
  containerStyle?: StyleProp<ViewStyle>;
  showChevron?: boolean;
  strongValue?: boolean;
  error?: FieldErrorValue;
  required?: boolean;
}

/** A field that opens a picker sheet instead of the keyboard. */
export function SelectField({
  label,
  value,
  placeholder,
  onPress,
  containerStyle,
  showChevron,
  strongValue,
  error,
  required,
}: SelectProps) {
  return (
    <View style={containerStyle}>
      {label ? <FieldLabel required={required}>{label}</FieldLabel> : null}
      <ScalePressable
        accessibilityRole="button"
        onPress={onPress}
        scaleTo={0.985}
        style={[styles.box, error ? styles.boxError : null]}>
        <AppText
          numberOfLines={1}
          style={[
            styles.selectText,
            {
              color: value
                ? strongValue
                  ? colors.text
                  : colors.textSecondary
                : colors.textPlaceholder,
            },
          ]}>
          {value || placeholder}
        </AppText>
        {showChevron ? <ChevronDown size={19} color={colors.textSecondary} /> : null}
      </ScalePressable>
      <FieldError error={error} />
    </View>
  );
}

const styles = StyleSheet.create({
  label: { marginBottom: 6, marginLeft: 2, color: colors.textSecondary },
  required: { color: colors.primary },
  error: { marginTop: 4, marginLeft: 2, fontSize: 13, color: colors.primary },
  box: {
    minHeight: 48,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
  },
  boxFocused: {
    borderColor: colors.ink,
    borderWidth: 1.5,
  },
  boxError: {
    borderColor: colors.primary,
    borderWidth: 1.5,
  },
  multiline: { alignItems: 'flex-start' },
  input: {
    flex: 1,
    minWidth: 0,
    height: 46,
    fontFamily: fonts.regular,
    fontSize: 15,
    color: colors.text,
    padding: 0,
  },
  eyeBtn: { paddingLeft: 8, paddingVertical: 6 },
  selectText: { flex: 1, minWidth: 0, fontSize: 15, fontFamily: fonts.regular },
});
