import React from 'react';
import { View, ScrollView, StatusBar, TouchableOpacity } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import GradientHeader from '../components/GradientHeader';
import { AppText as Text } from '../components/IMEText';
import { COLORS } from './theme';
import { FeesDetailsStyles as styles } from './screenStyles';

const FeeAmount = ({ amount }) => (
    <View style={styles.feeRow}>
        <Text style={styles.feeLabel}>One-Time Membership Fee:</Text>
        <Text style={styles.feeAmount}>{amount}</Text>
    </View>
);

const FeesDetailsScreen = ({ navigation }) => {
    const { top, bottom } = useSafeAreaInsets();
    return (
        <View style={styles.root}>
            <GradientHeader style={[styles.header, { paddingTop: top + 8 }]}>
                <StatusBar barStyle="light-content" backgroundColor={COLORS.headerStart} />
                <View style={styles.headerRow}>
                    <TouchableOpacity
                        accessibilityRole="button"
                        accessibilityLabel="Go back"
                        onPress={() => navigation.goBack()}
                        style={styles.backBtn}
                    >
                        <MaterialCommunityIcons name="arrow-left" size={22} color={COLORS.white} />
                    </TouchableOpacity>
                    <Text accessibilityRole="header" style={styles.headerTitle}>Fee Structure</Text>
                </View>
            </GradientHeader>

            <ScrollView contentContainerStyle={[styles.scroll, { paddingBottom: bottom + 24 }]}>
                <Text accessibilityRole="header" style={styles.sectionTitle}>
                    ADMISSION FEES AND MEMBERSHIP CONTRIBUTIONS
                </Text>

                <View style={styles.section}>
                    <Text accessibilityRole="header" style={styles.heading}>
                        1. Municipal and Private Engineers / Planners
                    </Text>
                    <Text accessibilityRole="header" style={styles.subheading}>
                        a) Municipal Engineers / Planners (Serving or Retired) (Voting rights)
                    </Text>
                    <Text style={styles.body}>
                        Engineers and Planners serving or retired from Municipal Corporations, Municipalities, Town Panchayats and Urban Parastatal Organisations shall be eligible for membership under this category.
                    </Text>
                    <FeeAmount amount="₹1,000/-" />
                    <Text accessibilityRole="header" style={[styles.subheading, styles.dividedSubheading]}>
                        b) Private/Registered Engineers (Associate Members)
                    </Text>
                    <Text style={styles.body}>
                        Private/Registered Engineers engaged in engineering, infrastructure development, urban planning and related professional activities shall be eligible for membership under this category.
                    </Text>
                    <FeeAmount amount="₹1,000/-" />
                </View>

                <View style={styles.section}>
                    <Text accessibilityRole="header" style={styles.heading}>
                        2. Associate Members – Industry, Corporate, Professionals and Others
                    </Text>
                    <Text style={styles.body}>
                        Industry, Corporate Professionals, Consultants, Project Management Consultants (PMC) and Agencies engaged in urban infrastructure, engineering and planning activities shall be eligible for Associate Membership.
                    </Text>
                    <FeeAmount amount="₹5,000/-" />
                </View>

                <View style={styles.section}>
                    <Text accessibilityRole="header" style={styles.heading}>3. Student Members</Text>
                    <Text style={styles.body}>
                        Students pursuing Engineering or Planning courses in recognised Universities, IITs, NITs, Engineering Colleges and Polytechnics shall be eligible for Student Associate Membership.
                    </Text>
                    <Text style={styles.body}>
                        Student Membership shall remain valid until completion of the respective course, subject to a maximum period of four years.
                    </Text>
                    <FeeAmount amount="₹500/-" />
                </View>

                <View style={styles.section}>
                    <Text accessibilityRole="header" style={styles.heading}>4. Admission and Approval</Text>
                    <Text style={styles.body}>
                        PAN number entry shall be mandatory for <Text style={styles.emphasis}>Category 2 – Associate Members (Industry, Corporate, Professionals and Others)</Text> for admission purposes.
                    </Text>
                    <Text style={styles.body}>
                        All membership applications shall be subject to eligibility criteria and approval as prescribed in the IUEI Bylaws.
                    </Text>
                </View>

                <View style={styles.section}>
                    <Text accessibilityRole="header" style={styles.heading}>5. Revision of Membership Fees</Text>
                    <Text style={styles.body}>
                        The membership fees mentioned above are the current one-time fees. These fees may be revised from time to time by IUEI. Any revised fees shall apply to new applicants from the effective date of the revision. Members who have already paid their membership fees will not be required to pay any additional admission fee due to future revisions.
                    </Text>
                </View>
            </ScrollView>
        </View>
    );
};

export default FeesDetailsScreen;
