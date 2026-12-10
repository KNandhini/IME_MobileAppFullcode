import GradientHeader from '../components/GradientHeader';
import { COLORS } from './theme';
import React from 'react';
import { View, ScrollView, StatusBar, TouchableOpacity } from 'react-native';
import { AppText as Text } from '../components/IMEText';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { GovernanceDetailsStyles as styles } from './screenStyles';

const NAVY = COLORS.dark;
const GOLD = COLORS.accent;
const LIGHT = COLORS.bg;
const WHITE = COLORS.white;
const GREY = '#6B7A8D';

const OFFICE_BEARERS = [
    {
        title: 'President',
        icon: 'account-star-outline',
        desc: 'Oversees the institution, chairs Executive Committee and General Body meetings, and casts the deciding vote in a tie except on special resolutions.',
    },
    {
        title: 'Vice President',
        icon: 'account-star-outline',
        desc: "Performs the President's roles and responsibilities in their absence.",
    },
    {
        title: 'Secretary General',
        icon: 'briefcase-outline',
        desc: 'Administrative head responsible for the day-to-day running of the institution.',
    },
    {
        title: 'Treasurer General',
        icon: 'cash-check',
        desc: 'In charge of receipts and expenditure; maintains accounts as per audit requirements.',
    },
    {
        title: 'Convener',
        icon: 'account-group-outline',
        desc: 'Coordinates between the Executive Committee and Governing Council and liaises with partner institutions on MoUs.',
    },
];

const GovernanceDetailsScreen = ({ navigation }) => {
    return (
        <View style={styles.root}>
          
            
                <GradientHeader style={styles.header}>
            <StatusBar barStyle="light-content" backgroundColor={COLORS.headerStart} />
            
                        <View style={styles.headerRow}>
                            <TouchableOpacity
                                onPress={() => navigation.goBack()}
                                style={styles.backBtn}
                            >
                                <MaterialCommunityIcons
                                    name="arrow-left"
                                    size={22}
                                    color={WHITE}
                                />
                            </TouchableOpacity>
            
                            <Text style={styles.headerTitle}>Governance</Text>
                        </View>
            
            
            
            
                    </GradientHeader>

            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>
                <View style={styles.advisoryCard}>
                    <View style={styles.cardHeadRow}>
                        <MaterialCommunityIcons name="account-supervisor-outline" size={20} color={GOLD} />
                        <Text style={styles.advisoryTitle}>Governing Councils and Executive Committees</Text>
                    </View>
                    <Text style={styles.advisoryText}>
                        The 15-member State Governing Council includes five zonal representatives, seven Executive Committee members (President, Vice President, Secretary, Treasurer, and three Executive Members), two women representatives, and a retired senior engineer as convener. The 15-member National Governing Council includes five zonal representatives, five rotating state representatives, three founding-state representatives, one national coordinator, and one woman representative. Executive Committee and Governing Council terms are three years.
                    </Text>
                </View>

                <Text style={styles.sectionLabel}>Office Bearers</Text>
                {OFFICE_BEARERS.map((role, i) => (
                    <View key={i} style={styles.card}>
                        <View style={styles.cardHead}>
                            <View style={styles.iconWrap}>
                                <MaterialCommunityIcons name={role.icon} size={20} color={GOLD} />
                            </View>
                            <Text style={styles.cardTitle}>{role.title}</Text>
                        </View>
                        <Text style={styles.cardBody}>{role.desc}</Text>
                    </View>
                ))}

                <View style={styles.meetingsCard}>
                    <Text style={styles.meetingsTitle}>Management Meetings</Text>
                    <Text style={styles.cardBody}>
                        The State Executive Committee meets monthly or as needed and the State Governing Council meets every three months. The National Executive Committee meets every two months and the National Governing Council every four months. The AGM is held within six months of the financial year-end with 21 days’ notice. General Body quorum is one-third of members on the roll or 50, whichever is less.
                    </Text>
                </View>

                <View style={styles.officeCard}>
                    <MaterialCommunityIcons name="map-marker-outline" size={20} color={GOLD} />
                    <View style={styles.officeContent}>
                        <Text style={styles.officeLabel}>Registered Office</Text>
                        <Text style={styles.officeText}>
                            18/36, First Floor, MM Flats, Big Street, Triplicane,{'\n'}Chennai 600005, Tamil Nadu
                        </Text>
                    </View>
                </View>
            </ScrollView>
        </View>
    );
};



export default GovernanceDetailsScreen;