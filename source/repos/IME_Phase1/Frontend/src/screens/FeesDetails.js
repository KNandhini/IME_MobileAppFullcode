import GradientHeader from '../components/GradientHeader';
import { COLORS } from './theme';
import React from 'react';
import { View, ScrollView, StatusBar, TouchableOpacity } from 'react-native';
import { AppText as Text } from '../components/IMEText';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { FeesDetailsStyles as styles } from './screenStyles';

const NAVY = COLORS.primary;
const GOLD = COLORS.accent;
const LIGHT = COLORS.bg;
const WHITE = COLORS.white;
const GREY = '#6B7A8D';
const FEES = [
    { category: 'Serving or retired members (life)', inr: '₹1,000' },
    { category: 'Associate members (life)', inr: '₹5,000' },
    { category: 'Student members', inr: '₹500' },
    { category: 'Institutional members (life)', inr: '₹5,000' },
    { category: 'Honorary fellows', inr: 'No fee' },
    { category: 'Mentors, patrons, chairs, sponsors, and donors', inr: '₹5,000 minimum' },
];


const FeesDetailsScreen = ({ navigation }) => {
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

                <Text style={styles.headerTitle}>Fee Structure</Text>
            </View>




        </GradientHeader>
            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>
                <Text style={styles.introText}>
                    One-time admission fees under the IUEI by-laws.
                </Text>

                <View style={styles.table}>
                    <View style={[styles.row, styles.tableHead]}>
                        <Text style={[styles.cellCategory, styles.headText]}>Category</Text>
                        <Text style={[styles.cellAmount, styles.headText]}>INR</Text>
                    </View>
                    {FEES.map((f, i) => (
                        <View key={i} style={[styles.row, i % 2 === 1 && styles.rowAlt]}>
                            <Text style={styles.cellCategory}>{f.category}</Text>
                            <Text style={styles.cellAmount}>{f.inr}</Text>
                        </View>
                    ))}
                </View>

                <Text style={styles.note}>
                    Applicable taxes and GST are extra. Student membership lasts until course completion, up to four years. The Governing Council or National Governing Council determines contributions for mentors, patrons, chairs, sponsors, and donors.
                </Text>

                <View style={styles.paymentCard}>
                    <View style={styles.cardHead}>
                        <MaterialCommunityIcons name="bank-transfer" size={20} color={GOLD} />
                        <Text style={styles.paymentTitle}>Payment Details</Text>
                    </View>
                    <Text style={styles.cardBody}>
                        Pay by online transfer to the institution’s account or via QR or UPI in the official app. Receipts are generated online. Cash payments are prohibited.
                    </Text>
                </View>
            </ScrollView>
        </View>
    );
};



export default FeesDetailsScreen;