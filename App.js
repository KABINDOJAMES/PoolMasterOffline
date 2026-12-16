import React, { useState, useEffect } from 'react';
import { StatusBar, Alert } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { COLORS, DEFAULT_SETTINGS } from './src/constants/theme';
import HomeScreen from './src/screens/HomeScreen';
import GameScreen from './src/screens/GameScreen';
import SettingsScreen from './src/screens/SettingsScreen';

const PROFILE_KEY = '@pool_master_offline_profile_v1';
const SETTINGS_KEY = '@pool_master_offline_settings_v1';

const DEFAULT_PROFILE = {
  coins: 150,
  xp: 0,
  gamesPlayed: 0,
  wins: 0,
  ballsPocketed: 0,
  unlockedCues: ['maple'],
  equippedCue: 'maple',
};

export default function App() {
  const [profile, setProfile] = useState(DEFAULT_PROFILE);
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const [activeMatch, setActiveMatch] = useState(null);
  const [showSettings, setShowSettings] = useState(false);

  useEffect(() => {
    Promise.all([
      AsyncStorage.getItem(PROFILE_KEY),
      AsyncStorage.getItem(SETTINGS_KEY),
    ])
      .then(([rawProfile, rawSettings]) => {
        if (rawProfile) {
          setProfile({ ...DEFAULT_PROFILE, ...JSON.parse(rawProfile) });
        }
        if (rawSettings) {
          setSettings({ ...DEFAULT_SETTINGS, ...JSON.parse(rawSettings) });
        }
      })
      .catch(() => {});
  }, []);

  const saveProfile = (updated) => {
    setProfile(updated);
    AsyncStorage.setItem(PROFILE_KEY, JSON.stringify(updated)).catch(() => {});
  };

  const saveSettings = (updated) => {
    setSettings(updated);
    AsyncStorage.setItem(SETTINGS_KEY, JSON.stringify(updated)).catch(() => {});
  };

  const handleBuyOrEquipCue = (cue) => {
    if (profile.unlockedCues.includes(cue.id)) {
      saveProfile({ ...profile, equippedCue: cue.id });
      return;
    }
    if (profile.coins < cue.price) {
      Alert.alert(
        'Insufficient Coins',
        `You need ${cue.price} coins to unlock ${cue.name}.`
      );
      return;
    }
    saveProfile({
      ...profile,
      coins: profile.coins - cue.price,
      unlockedCues: [...profile.unlockedCues, cue.id],
      equippedCue: cue.id,
    });
  };

  const handleMatchComplete = ({ won, coins, xp, ballsPocketed = 0 }) => {
    saveProfile({
      ...profile,
      coins: profile.coins + coins,
      xp: profile.xp + xp,
      gamesPlayed: profile.gamesPlayed + 1,
      wins: profile.wins + (won ? 1 : 0),
      ballsPocketed: profile.ballsPocketed + ballsPocketed,
    });
  };

  return (
    <SafeAreaProvider>
      <SafeAreaView style={{ flex: 1, backgroundColor: COLORS.bg }}>
        <StatusBar barStyle="light-content" backgroundColor={COLORS.bg} />
        {activeMatch ? (
          <GameScreen
            config={activeMatch}
            profile={profile}
            settings={settings}
            onExit={() => setActiveMatch(null)}
            onMatchComplete={handleMatchComplete}
          />
        ) : showSettings ? (
          <SettingsScreen
            settings={settings}
            onSettingsUpdated={saveSettings}
            onBack={() => setShowSettings(false)}
          />
        ) : (
          <HomeScreen
            profile={profile}
            onStartMatch={(matchConfig) => setActiveMatch(matchConfig)}
            onBuyOrEquipCue={handleBuyOrEquipCue}
            onOpenSettings={() => setShowSettings(true)}
          />
        )}
      </SafeAreaView>
    </SafeAreaProvider>
  );
}
