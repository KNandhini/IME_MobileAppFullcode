import GradientHeader from '../components/GradientHeader';
import { COLORS } from './theme';
import React from 'react';
import { View, ScrollView, StatusBar, TouchableOpacity } from 'react-native';
import { AppText as Text } from '../components/IMEText';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { MembershipDetailsStyles as styles } from './screenStyles';

const NAVY = COLORS.dark;
const GOLD = COLORS.accent;
const LIGHT = COLORS.bg;
const WHITE = COLORS.white;
const GREY = '#6B7A8D';

const MEMBERSHIP_TIERS = [
    {
        title: 'Members (Fellow Members)',
        icon: 'account-tie-outline',
        eligibility: 'Serving or Retired Municipal Engineers and Planners in municipal corporations, municipalities, town panchayats, or urban parastatals with a degree or diploma in engineering or planning. Only this grade may vote or stand for election, subject to the applicable eligibility rules.',
    },
    {
        title: 'Honorary Fellows',
        icon: 'crown-outline',
        eligibility: 'Eminent persons selected by the Governing Council or National Governing Council.',
    },
    {
        title: 'Associate Members',
        icon: 'account-outline',
        eligibility: 'Industry and corporate applicants, private professionals, consultants, project management consultants, and agencies working in urban infrastructure and engineering planning.',
    },
    {
        title: 'Student Members',
        icon: 'school-outline',
        eligibility: 'Engineering or planning students at universities, IITs, NITs, engineering colleges, polytechnics, and ITIs.',
    },
    {
        title: 'Institutional Members',
        icon: 'office-building-outline',
        eligibility: 'Colleges, polytechnics, training institutions, urban local bodies, and parastatals.',
    },
    {
        title: 'Mentors, Patrons, and Chairs',
        icon: 'account-star-outline',
        eligibility: 'Subject experts and academic or training institutions.',
    },
    {
        title: 'Sponsors and Donors',
        icon: 'hand-heart-outline',
        eligibility: 'Corporate companies in urban infrastructure.',
    },
];

const MembershipDetailsScreen = ({ navigation }) => {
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

                <Text style={styles.headerTitle}>Membership</Text>
            </View>




        </GradientHeader>
            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>
                <Text style={styles.introText}>
                    Membership grades and eligibility under the IUEI by-laws.
                </Text>

                {MEMBERSHIP_TIERS.map((tier, i) => (
                    <View key={i} style={styles.card}>
                        <View style={styles.cardHead}>
                            <View style={styles.iconWrap}>
                                <MaterialCommunityIcons name={tier.icon} size={22} color={GOLD} />
                            </View>
                            <View style={styles.cardContent}>
                                <Text style={styles.cardTitle}>{tier.title}</Text>
                            </View>
                        </View>
                        <Text style={styles.cardBody}>{tier.eligibility}</Text>
                    </View>
                ))}

                <View style={styles.benefitsCard}>
                    <Text style={styles.benefitsTitle}>Member Benefits</Text>
                    {[
                        'Access to technical conferences, exhibitions and seminars',
                        'E-magazines and technical publications',
                        'Opportunities for higher studies and exchange visits abroad',
                        'Welfare schemes: health awareness, language proficiency, guidance for higher learning',
                        'Eligibility for institutional support — arbitration, adjudication, technical audit',
                    ].map((b, i) => (
                        <View key={i} style={styles.benefitRow}>
                            <MaterialCommunityIcons name="check-circle" size={16} color={GOLD} style={{ marginTop: 1 }} />
                            <Text style={styles.benefitText}>{b}</Text>
                        </View>
                    ))}
                </View>
            </ScrollView>
        </View>
    );
};



export default MembershipDetailsScreen;