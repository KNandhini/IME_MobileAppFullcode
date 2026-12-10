import { COLORS } from './theme';
import React, { useEffect, useRef, useState } from 'react';
import { View, StyleSheet, ScrollView, Animated, StatusBar, TouchableOpacity, SafeAreaView } from 'react-native';
import { AppText as Text, AppTextSizeProvider } from '../components/IMEText';
import { MaterialIcons } from '@expo/vector-icons';
import GradientHeader from '../components/GradientHeader';
import {
    Accordion,
    SubAccordion,
    NumberedItem as BaseNumberedItem,
    BulletItem as BaseBulletItem,
} from '../components/Accordion';
import IMELogo from '../components/IMELogo';

const NAVY = COLORS.dark;
const ROYAL = COLORS.primary;
const GOLD = COLORS.accent;
const BG = COLORS.bg;
const NumberedItem = (props) => <BaseNumberedItem {...props} textAlign="left" />;
const BulletItem = (props) => <BaseBulletItem {...props} textAlign="left" />;

// ─────────────────────────────────────────────────────────────────────────
// Section registry — drives both the quick-nav chips and the scroll targets.
// Keeping this in one place makes it easy to reorder or add sections later
// without touching the chip bar and the accordions separately.
// ─────────────────────────────────────────────────────────────────────────
const SECTIONS = [
    { key: 'vision', label: 'Vision', icon: 'visibility' },
    { key: 'mission', label: 'Mission', icon: 'flag' },
    { key: 'objectives', label: 'Objectives', icon: 'track-changes' },
    { key: 'aims', label: 'Aims & Objects', icon: 'assignment' },
    { key: 'moa', label: 'MoA', icon: 'description' },
    { key: 'mou', label: 'MoU', icon: 'handshake' },
    { key: 'byelaws', label: 'Bye-Laws', icon: 'gavel' },
];

const AboutIMEScreen = ({ navigation }) => {
    const fadeAnim = useRef(new Animated.Value(0)).current;
    const scrollRef = useRef(null);
    const sectionY = useRef({});
    const [activeSection, setActiveSection] = useState('vision');

    useEffect(() => {
        Animated.timing(fadeAnim, { toValue: 1, duration: 600, useNativeDriver: true }).start();
    }, []);

    const scrollToSection = (key) => {
        setActiveSection(key);
        const y = sectionY.current[key];
        if (scrollRef.current && typeof y === 'number') {
            scrollRef.current.scrollTo({ y: Math.max(y - 12, 0), animated: true });
        }
    };

    const registerY = (key) => (e) => {
        sectionY.current[key] = e.nativeEvent.layout.y;
    };

    return (
        <AppTextSizeProvider fontSize={14}>
        <SafeAreaView style={styles.root}>
            <StatusBar backgroundColor={COLORS.headerStart} barStyle="light-content" />

            {/* Top banner */}
            <GradientHeader style={styles.banner}>
                {/*<TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
                    <MaterialIcons name="arrow-back" size={22} color={COLORS.white} />
                </TouchableOpacity>*/}
                
                <Text style={styles.bannerTitle}>Institutional Profile (India)</Text>
            </GradientHeader>

            {/* Quick-nav chip bar */}
            <View style={styles.navWrap}>
                <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.navContent}>
                    {SECTIONS.map((s) => {
                        const active = activeSection === s.key;
                        return (
                            <TouchableOpacity
                                key={s.key}
                                style={[styles.navChip, active && styles.navChipActive]}
                                onPress={() => scrollToSection(s.key)}
                                activeOpacity={0.8}>
                                <MaterialIcons
                                    name={s.icon}
                                    size={15}
                                    color={active ? COLORS.white : GOLD}
                                />
                                <Text style={[styles.navChipText, active && styles.navChipTextActive]}>
                                    {s.label}
                                </Text>
                            </TouchableOpacity>
                        );
                    })}
                </ScrollView>
            </View>

            <Animated.ScrollView
                ref={scrollRef}
                style={{ opacity: fadeAnim }}
                contentContainerStyle={styles.scrollContent}
                showsVerticalScrollIndicator={false}
                scrollEventThrottle={16}>

                {/* Quick facts strip — the details people look up most, at a glance */}
                <View style={styles.factsCard}>
                    <View style={styles.factRow}>
                        <View style={styles.factIconWrap}>
                            <MaterialIcons name="place" size={16} color={GOLD} />
                        </View>
                        <Text style={styles.factLabel}>Registered Office</Text>
                        <Text style={styles.factValue}>Chennai, Tamil Nadu</Text>
                    </View>
                    <View style={styles.factDivider} />
                    <View style={styles.factRow}>
                        <View style={styles.factIconWrap}>
                            <MaterialIcons name="public" size={16} color={GOLD} />
                        </View>
                        <Text style={styles.factLabel}>Area of Operation</Text>
                        <Text style={styles.factValue}>All-India</Text>
                    </View>
                    <View style={styles.factDivider} />
                    <View style={styles.factRow}>
                        <View style={styles.factIconWrap}>
                            <MaterialIcons name="star" size={16} color={GOLD} />
                        </View>
                        <Text style={styles.factLabel}>Founding Chapter</Text>
                        <Text style={styles.factValue}>Tamil Nadu (Chennai)</Text>
                    </View>
                </View>

                {/* 1. Vision */}
                <View onLayout={registerY('vision')}>
                    <Accordion title="Vision" icon="visibility" defaultOpen>
                        <Text style={styles.paragraph}>
                            To be the apex professional body for Urban Engineers in India,
                            fostering excellence, innovation, and sustainability in urban
                            infrastructure to engineer livable, resilient, and inclusive
                            cities across the nation.
                        </Text>
                    </Accordion>
                </View>

                {/* 2. Mission */}
                <View onLayout={registerY('mission')}>
                    <Accordion title="Mission" icon="flag">
                        <NumberedItem number="1" heading="Professional Development" text="Upgrade skills of municipal engineers across all States/UTs in roads, water supply, sewerage, street lighting, solid waste, survey & planning, and urban greenery through training, certification, and knowledge exchange." />
                        <NumberedItem number="2" heading="Policy Advocacy" text="Serve as a technical think-tank to MoHUA, State Governments, and ULBs on urban infrastructure norms, service standards, and municipal reforms." />
                        <NumberedItem number="3" heading="Knowledge Hub" text="Disseminate best practices, research, and technology solutions for Indian cities through journals, conferences, and digital platforms." />
                        <NumberedItem number="4" heading="Ethics & Standards" text="Promote professional ethics, safety, and citizen-centric engineering practices in municipal governance." />
                        <NumberedItem number="5" heading="Networking" text="Connect municipal engineers pan-India and foster collaboration with CPWD, PWD, smart city SPVs, academia, and global bodies." />
                    </Accordion>
                </View>

                {/* 3. Core Objectives */}
                <View onLayout={registerY('objectives')}>
                    <Accordion title="Core Objectives" icon="track-changes">
                        <SubAccordion title="Technical">
                            <BulletItem text="Train urban engineers in water supply, wastewater, roads and bridges, stormwater drainage, waste management, green energy and buildings, lighting, urban greenery, drone surveys, and GIS planning." />
                            <BulletItem text="Develop standards, drawings, manuals, and model by-laws. Promote AI, SCADA, IoT, LiDAR, and digital twins for operation and maintenance." />
                        </SubAccordion>
                        <SubAccordion title="Professional">
                            <BulletItem text="Represent and recognise urban engineers nationally and internationally. Conduct training, certification, conferences, and exhibitions, and publish technical material." />
                            <BulletItem text="Institute national awards, honour senior engineers after 25 years of service, and establish state and student chapters." />
                        </SubAccordion>
                        <SubAccordion title="General">
                            <BulletItem text="Collaborate with national and international bodies and apply surplus to IUEI’s objectives." />
                        </SubAccordion>
                    </Accordion>
                </View>

                {/* 4. Aims & Objects (moved up next to Objectives — reads better right after Core Objectives) */}
                <View onLayout={registerY('aims')}>
                    <Accordion title="Aims & Objects" icon="assignment">
                        <SubAccordion title="A. Technical Objects" defaultOpen>
                            <NumberedItem number="1" text="To train urban engineers in water supply, wastewater, roads and bridges, stormwater drains, solid waste, green energy and buildings, lighting, urban greenery, drone surveys, and GIS planning." />
                            <NumberedItem number="2" text="To develop technical standards, manuals, SOPs, and model bye-laws for Indian ULBs." />
                            <NumberedItem number="3" text="To promote AI, SCADA, IoT, LiDAR, and digital twins for operation and maintenance." />
                            <NumberedItem number="4" text="To undertake research, pilot projects, consultancy, arbitration, and adjudication, document best practices, and develop a ten-year career roadmap from junior and assistant engineer to chief engineer." />
                        </SubAccordion>
                        <SubAccordion title="B. Professional Objects">
                            <NumberedItem number="1" text="To represent municipal engineers at national level with MoHUA, CPHEEO, NIUA, State Governments, and ULBs." />
                            <NumberedItem number="2" text="To work for cadre strengthening, service conditions, and professional recognition of municipal engineers." />
                            <NumberedItem number="3" text="To conduct training, workshops, certification programs, and All-India conferences." />
                            <NumberedItem number="4" text="To publish journals, newsletters, and technical papers." />
                            <NumberedItem number="5" text="To institute National Awards for Excellence in Municipal Engineering." />
                            <NumberedItem number="6" text="To establish state and student chapters and honour senior engineers after 25 years of service." />
                        </SubAccordion>
                        <SubAccordion title="C. General Objects">
                            <NumberedItem number="1" text="To collaborate with national/international bodies in the urban sector." />
                            <NumberedItem number="2" text="Income shall be applied solely towards promotion of objects. No profit distribution." />
                        </SubAccordion>
                    </Accordion>
                </View>

                {/* 5. Memorandum of Association — signature/witness content removed */}
                <View onLayout={registerY('moa')}>
                    <Accordion title="Memorandum of Association (MoA)" icon="description" titleStyle={styles.documentAccordionTitle}>
                        <View style={styles.docCard}>
                            <Text style={styles.docLabel}>Name</Text>
                            <Text style={styles.docParagraph}>
                                The name of the Society shall be "Institution of Urban
                                Engineers, India(IUEI)", hereinafter referred to as "IUEI".
                            </Text>

                            <Text style={[styles.docLabel, { marginTop: 12 }]}>Registered Office</Text>
                            <Text style={styles.docParagraph}>
                                18/36, First Floor, MM Flats, Big Street, Triplicane,{'\n'}Chennai 600005, Tamil Nadu
                            </Text>

                            <Text style={[styles.docLabel, { marginTop: 12 }]}>Formation</Text>
                            <Text style={styles.docParagraph}>26 August 2026</Text>

                            <Text style={[styles.docLabel, { marginTop: 12 }]}>Registrar’s Jurisdiction</Text>
                            <Text style={styles.docParagraph}>District Registrar, Chennai South</Text>

                            <Text style={[styles.docLabel, { marginTop: 12 }]}>Area of Operation</Text>
                            <Text style={styles.docParagraph}>India</Text>

                            <Text style={[styles.docLabel, { marginTop: 12 }]}>Bank Account</Text>
                            <Text style={styles.docParagraph}>
                                A nationalised or scheduled bank selected by the Governing Council or National Governing Council.
                            </Text>
                        </View>
                    </Accordion>
                </View>

                {/* 6. MoU */}
                <View onLayout={registerY('mou')}>
                    <Accordion title="Memorandum of Understanding (MoU)" icon="handshake" titleStyle={styles.documentAccordionTitle}>
                        <View style={styles.docCard}>
                            <Text style={styles.docLabel}>Approval and Signing</Text>
                            <Text style={styles.docParagraph}>
                                Partner MoUs require approval by the Governing Council and Executive Committee. The President and Secretary General or Secretary sign jointly. For training MoUs, the Governing Council authorises a senior council member as convener to sign jointly with the partner. The Governing Council decides revenue sharing.
                            </Text>
                        </View>
                    </Accordion>
                </View>

                {/* 7. Bye-Laws */}
                <View onLayout={registerY('byelaws')}>
                    <Accordion title="Bye-Laws" icon="gavel">
                        <SubAccordion title="1. Membership">
                            <Text style={styles.paragraph}>
                                Members (Fellow Members) are serving or retired urban engineers and planners with an engineering or planning degree or diploma. Other grades include Honorary Fellows, Associate, Student, and Institutional Members. The by-laws also cover mentors, patrons, chairs, sponsors, and donors. Only Members (Fellow Members) may vote or stand for election, subject to the applicable eligibility rules. Admission fees are paid online.
                            </Text>
                        </SubAccordion>

                        <SubAccordion title="2. Management">
                            <Text style={styles.paragraph}>
                                The State Governing Council and National Governing Council each have 15 members. The State Executive Committee has seven members who also sit on the State Governing Council. Executive Committee and Governing Council terms are three years at both levels.
                            </Text>
                        </SubAccordion>

                        <SubAccordion title="3. State Units">
                            <Text style={styles.paragraph}>
                                Tamil Nadu is the founding state. State Governing Councils and Union Territories send rotating representatives to the national body under the by-laws.
                            </Text>
                        </SubAccordion>

                        <SubAccordion title="4. Meetings">
                            <Text style={styles.paragraph}>
                                The State Executive Committee meets monthly or as needed. The State Governing Council meets every three months, the National Executive Committee every two months, and the National Governing Council every four months. The AGM is held within six months of the financial year-end with 21 days’ notice. General Body quorum is one-third of members on the roll or 50, whichever is less.
                            </Text>
                        </SubAccordion>

                        <SubAccordion title="5. Funds">
                            <Text style={styles.paragraph}>
                                The Governing Council or National Governing Council selects a nationalised or scheduled bank. The President and Treasurer, or the Secretary and Treasurer, operate the account jointly under the bank resolution. State units retain 70% of membership fees and remit 30% to the national secretariat in Tamil Nadu within 30 days. A Chartered Accountant appointed by the AGM audits the accounts annually.
                            </Text>
                        </SubAccordion>

                        <SubAccordion title="6. Amendments">
                            <Text style={styles.paragraph}>
                                Amendments require a special resolution approved by at least three-fourths of eligible voters present in person at a General Meeting. The notice must specify the special resolution and normally be issued at least 21 days in advance.
                            </Text>
                        </SubAccordion>

                        <SubAccordion title="7. Dissolution">
                            <Text style={styles.paragraph}>
                                Dissolution requires a special resolution and follows Sections 41 and 42 of the Tamil Nadu Societies Registration Act, 1975. After debts are settled, remaining property goes to a registered association with the same or similar objectives, as determined by special resolution.
                            </Text>
                        </SubAccordion>
                    </Accordion>
                </View>

                {/* Footer */}
                <View style={styles.footer}>
                    <Text style={styles.footerTitle}>
                        Institution of Urban Engineers, India (IUEI)
                    </Text>
                    <Text style={styles.footerTagline}>
                        "Engineering Better Cities for Tomorrow"
                    </Text>
                    <Text style={styles.footerCopy}>© IUEI</Text>
                </View>
            </Animated.ScrollView>
        </SafeAreaView>
        </AppTextSizeProvider>
    );
};

const styles = StyleSheet.create({
    root: { flex: 1, backgroundColor: BG },

    banner: {
        alignItems: 'center',
        paddingTop: 14,
        paddingBottom: 18,
        borderBottomLeftRadius: 24,
        borderBottomRightRadius: 24,
    },
    backBtn: {
        position: 'absolute', top: 14, left: 14, zIndex: 10,
        width: 36, height: 36, borderRadius: 18,
        backgroundColor: 'rgba(255,255,255,0.15)',
        alignItems: 'center', justifyContent: 'center',
    },
    bannerTitle: {
        color: COLORS.white, fontSize: 18, fontWeight: '800',
        marginTop: 8, letterSpacing: 0.3,
    },

    // Quick-nav chip bar
    navWrap: {
        backgroundColor: COLORS.white,
        borderBottomWidth: 1,
        borderBottomColor: '#E2E8F0',
        paddingVertical: 10,
    },
    navContent: { paddingHorizontal: 14, gap: 8 },
    navChip: {
        flexDirection: 'row', alignItems: 'center', gap: 6,
        paddingVertical: 7, paddingHorizontal: 12,
        borderRadius: 20,  backgroundColor: 'rgba(160,200,120,0.18)', 
        marginRight: 8,
    },
    navChipActive: { backgroundColor: GOLD },
    navChipText: { fontSize: 12.5, fontWeight: '700', color: GOLD },
    navChipTextActive: { color: COLORS.white },

    scrollContent: { padding: 16, paddingBottom: 30 },

    // Quick facts strip
    factsCard: {
        backgroundColor: COLORS.white, borderRadius: 14, padding: 14,
        marginBottom: 16, borderWidth: 1, borderColor: '#E2E8F0',
    },
    factRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4 },
    factIconWrap: {
        width: 26, height: 26, borderRadius: 13,
        backgroundColor: 'rgba(160,200,120,0.18)', // COLORS.accent (#A0C878) tinted
        alignItems: 'center', justifyContent: 'center',
    },
    factLabel: { fontSize: 12.5, color: '#64748B', flex: 1 },
    factValue: { fontSize: 12.5, fontWeight: '700', color: NAVY },
    factDivider: { height: 1, backgroundColor: '#F1F5F9', marginVertical: 4 },

    paragraph: {
        width: '100%',
        flexShrink: 1,
        fontSize: 13.5,
        color: '#1A1A1A',
        lineHeight: 21,
        textAlign: 'left',
    },
    documentAccordionTitle: { fontSize: 16, color: COLORS.text },
    docCard: {
        backgroundColor: BG, borderRadius: 10, padding: 14,
        borderWidth: 1, borderColor: '#E2E8F0',
    },
    docLabel: { fontSize: 13, fontWeight: '800', color: ROYAL, marginBottom: 4, letterSpacing: 0.5 },
    docParagraph: {
        width: '100%',
        flexShrink: 1,
        fontSize: 14.5,
        color: '#334155',
        lineHeight: 23,
        textAlign: 'left',
    },
    inlineHeading: { color: '#1A1A1A', fontWeight: '700' },

    footer: { alignItems: 'center', marginTop: 20, paddingHorizontal: 10 },
    footerTitle: { color: NAVY, fontSize: 13, fontWeight: '800', textAlign: 'center' },
    footerTagline: { color: GOLD, fontSize: 12, fontWeight: '600', marginTop: 4, textAlign: 'center' },
    footerCopy: { color: COLORS.placeholder, fontSize: 11, marginTop: 8 },
});

export default AboutIMEScreen;