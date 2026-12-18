import React from 'react';
import { View, TouchableOpacity, StyleSheet } from 'react-native';
import { AppText as Text } from './IMEText';
import { COLORS } from '../screens/theme';
import { logComponentError } from '../utils/errorHandler';

/**
 * Catches errors thrown while rendering any screen, saves them to the error log
 * and shows a friendly message instead of a crash.
 */
class ErrorBoundary extends React.Component {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error, info) {
    logComponentError(error, info?.componentStack);
  }

  render() {
    if (!this.state.hasError) return this.props.children;

    return (
      <View style={styles.container}>
        <Text style={styles.title}>Something went wrong</Text>
        <Text style={styles.message}>Please try again.</Text>
        <TouchableOpacity style={styles.button} onPress={() => this.setState({ hasError: false })}>
          <Text style={styles.buttonText}>Try again</Text>
        </TouchableOpacity>
      </View>
    );
  }
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.dark,
    padding: 24,
  },
  title: { fontSize: 20, fontWeight: '700', color: COLORS.white, marginBottom: 8 },
  message: { fontSize: 15, color: COLORS.white, marginBottom: 20, textAlign: 'center' },
  button: {
    backgroundColor: COLORS.accent,
    paddingVertical: 12,
    paddingHorizontal: 28,
    borderRadius: 10,
  },
  buttonText: { fontSize: 15, fontWeight: '700', color: COLORS.dark },
});

export default ErrorBoundary;
