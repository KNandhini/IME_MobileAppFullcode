import { COLORS } from './theme';
import React, { useRef, useEffect } from 'react';
import { View, ScrollView, Animated, TouchableOpacity, StatusBar, Linking } from 'react-native';
import { AppText as Text } from '../components/IMEText';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { AboutScreenStyles as styles } from './screenStyles';

// ── Palette ────────────────────────────────────────────────────
const NAVY = COLORS.primary;
const GOLD = COLORS.accent;
const LIGHT = COLORS.bg;
const WHITE = COLORS.white;
const GREY = '#6B7A8D';

// ── Data ───────────────────────────────────────────────────────
const STATS = [
  { value: '1688', label: 'First Municipal Institution (Madras)' },
  { value: '1919', label: 'Parent Body IEI Founded' },
  { value: '1993', label: '74th Amendment in Force' },
];

const QUICK_LINKS = [
  {
    title: 'History',
    icon: 'book-clock-outline',
    screen: 'HistoryDetails',
  },

  {
    title: 'Our Objectives',
    icon: 'target',
    screen: 'ObjectivesDetails',
  },
  {
    title: 'Governance',
    icon: 'gavel',
    screen: 'GovernanceDetails',
  },
  {
    title: 'Membership',
    icon: 'account-group',
    screen: 'MembershipDetails',
  },
  {
    title: 'Fee Structure',
    icon: 'cash-multiple',
    screen: 'FeesDetails',
  },


];

// ── Animated Fade-In ───────────────────────────────────────────
const FadeIn = ({ children, delay = 0, style }) => {
  const opacity = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(24)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(opacity, {
        toValue: 1, duration: 600, delay, useNativeDriver: true,
      }),
      Animated.timing(translateY, {
        toValue: 0, duration: 500, delay, useNativeDriver: true,
      }),
    ]).start();
  }, []);

  return (
    <Animated.View style={[{ opacity, transform: [{ translateY }] }, style]}>
      {children}
    </Animated.View>
  );
};

// ── Quick Link Card ────────────────────────────────────────────
const QuickLinkCard = ({ item, navigation, delay }) => (
  <FadeIn delay={delay}>
    <TouchableOpacity
      style={styles.linkCard}
      activeOpacity={0.7}
      onPress={() => navigation.navigate(item.screen)}
    >
      <View style={styles.linkIconWrap}>
        <MaterialCommunityIcons name={item.icon} size={22} color={GOLD} />
      </View>
      <View style={styles.linkTextWrap}>
        <Text style={styles.linkTitle}>{item.title}</Text>
      </View>
      <View style={styles.linkMoreWrap}>
        <Text style={styles.linkMore}>Click Here</Text>
        <MaterialCommunityIcons name="chevron-right" size={18} color={NAVY} />
      </View>
    </TouchableOpacity>
  </FadeIn>
);

// ── Main Screen ────────────────────────────────────────────────
const AboutScreen = ({ navigation }) => {
  const goldLine = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(goldLine, {
      toValue: 1, duration: 900, delay: 300, useNativeDriver: false,
    }).start();
  }, []);

  const goldWidth = goldLine.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 60],
  });

  return (
    <View style={styles.root}>
      <StatusBar barStyle="light-content" backgroundColor={COLORS.headerStart} />
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scroll}
      >
        {/* ── Hero Banner ── */}
        <LinearGradient
          colors={[COLORS.headerStart, COLORS.headerEnd]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={styles.hero}>
          <FadeIn delay={0}>
            <Text style={styles.heroEyebrow}>FORMED 26 AUGUST 2026</Text>
          </FadeIn>
          <FadeIn delay={100}>
            <Text style={styles.heroTitle}>Institution of{'\n'}Urban Engineers, India (IUEI)</Text>
          </FadeIn>
          <FadeIn delay={200}>
            <Animated.View style={[styles.goldDivider, { width: goldWidth }]} />
          </FadeIn>
          <FadeIn delay={300}>
            <Text style={styles.heroSubtitle}>
              Carrying forward more than three centuries of municipal engineering, since the first
              municipal institution was set up at Madras in 1688.
            </Text>
          </FadeIn>
          <View style={styles.decorCircle1} />
          <View style={styles.decorCircle2} />
        </LinearGradient>

        {/* ── Quick Stats ── */}
        <FadeIn delay={400}>
          <View style={styles.statsRow}>
            {STATS.map((s, i) => (
              <View key={i} style={[styles.statBox, i < STATS.length - 1 && styles.statBorder]}>
                <Text style={styles.statValue}>{s.value}</Text>
                <Text style={styles.statLabel}>{s.label}</Text>
              </View>
            ))}
          </View>
        </FadeIn>

        {/* ── Short Intro: About IUE ── */}
        <FadeIn delay={500}>
          <View style={styles.section}>
            <View style={styles.sectionHead}>
              <View style={styles.goldAccent} />
              <Text style={styles.sectionTitle}>About IUEI</Text>
            </View>
            <Text style={styles.bodyText}>
              Local bodies meet the basic needs of rural and urban populations — water,
              waste water, garbage, roads, street lighting, education, and health.
              Creating and maintaining these amenities has been the responsibility of
              local body engineers for more than three centuries, since the first municipal
              institution was installed at Madras in 1688.
            </Text>
            <Text style={[styles.bodyText, { marginTop: 10 }]}>
              The Institution of Engineers (India), founded in 1919, became the mother
              body behind institutions like the Institution of Public Health Engineers
              (Calcutta) and the Indian Water Works Association (Mumbai) — yet no
              separate institution exists for municipal engineers. The Institution of Urban Engineers, India (IUEI) was formed on 26 August 2026 to fill that gap.
            </Text>
          </View>
        </FadeIn>



        {/* ── Featured Cards (Quick Links) ── */}
        <View style={styles.linksWrap}>
          {QUICK_LINKS.map((item, i) => (
            <QuickLinkCard
              key={item.screen}
              item={item}
              navigation={navigation}
              delay={700 + i * 80}
            />
          ))}
        </View>
        {/* ── Contact Banner ── */}
        <FadeIn delay={800}>
          <View style={styles.contactBanner}>
            <Text style={styles.contactTitle}>Get In Touch</Text>
            <Text style={styles.contactSub}>
              Have questions about membership or our programs?
            </Text>
            <View style={styles.contactRow}>
              <TouchableOpacity
                style={styles.contactBtn}
                onPress={() => Linking.openURL('mailto:imeindia2026@gmail.com')}
              >
                <Text style={styles.contactBtnIcon}>✉️</Text>
                <Text style={styles.contactBtnText}>imeindia2026@gmail.com</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.contactBtn}
                onPress={() => Linking.openURL('tel:+917010208808')}
              >
                <Text style={styles.contactBtnIcon}>📞</Text>
                <Text style={styles.contactBtnText}>7010208808</Text>
              </TouchableOpacity>
            </View>
          </View>
        </FadeIn>
        {/* ── Footer ── */}
        <FadeIn delay={1300}>
          <View style={styles.footer}>
            <View style={styles.footerGoldLine} />
            <Text style={styles.footerText}>
              © {new Date().getFullYear()} Institution of Urban Engineers, India (IUEI)
            </Text>
            <Text style={styles.footerOfficeLabel}>Registered Office</Text>
            <Text style={styles.footerOfficeAddress}>
              18/36, First Floor, MM Flats, Big Street, Triplicane,{'\n'}Chennai 600005, Tamil Nadu
            </Text>

            <Text style={styles.footerSub}>All rights reserved</Text>
          </View>
        </FadeIn>
      </ScrollView>
    </View>
  );
};

// ── Styles ─────────────────────────────────────────────────────


export default AboutScreen;
