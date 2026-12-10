import GradientHeader from '../components/GradientHeader';
import { COLORS } from './theme';
import React from 'react';
import { View, ScrollView, TouchableOpacity, StatusBar } from 'react-native';
import { AppText as Text } from '../components/IMEText';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { ObjectivesdetailsscreenStyles as styles } from './screenStyles';

const NAVY = COLORS.dark;
const GOLD = COLORS.accent;
const LIGHT = COLORS.bg;
const WHITE = COLORS.white;
const GREY = '#6B7A8D';

const OBJECTIVES = [
    'Train urban engineers in water supply, wastewater, roads and bridges, stormwater drainage, solid waste, green energy and buildings, electrical and lighting systems, urban greenery, drone surveys, and GIS planning.',
    'Promote AI, SCADA, IoT, LiDAR, and digital twins for operation and maintenance. Develop technical standards, manuals, procedures, drawings, and model by-laws.',
    'Undertake research, pilot projects, consultancy, arbitration, and adjudication. Develop a ten-year career roadmap from junior and assistant engineer to chief engineer.',
    'Represent and recognise urban engineers nationally and internationally. Conduct training, certification, conferences and exhibitions, and publish papers, journals, and newsletters.',
    'Institute national awards, honour senior engineers after 25 years of service, and establish student and state chapters.',
    'Collaborate with national and international bodies and apply any surplus to the institution’s objectives.',
];

const ObjectivesDetailsScreen = ({ navigation }) => (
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

                <Text style={styles.headerTitle}>Our Objectives</Text>
            </View>




        </GradientHeader>

        <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
            <Text style={styles.introText}>

                Technical, professional, and general objectives of IUEI.

            </Text>
            {OBJECTIVES.map((obj, i) => (
                <View key={i} style={styles.row}>
                    <View style={styles.numWrap}>
                        <Text style={styles.numText}>{String(i + 1).padStart(2, '0')}</Text>
                    </View>
                    <Text style={styles.objText}>{obj}</Text>
                </View>
            ))}
        </ScrollView>
    </View>
);



export default ObjectivesDetailsScreen;