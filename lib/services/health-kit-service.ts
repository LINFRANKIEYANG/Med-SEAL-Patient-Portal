/**
 * Apple Health (HealthKit) Service
 * 
 * Integrates with react-native-health to read/write health data
 * from Apple Health on iOS devices.
 * 
 * Data types supported:
 * - Heart Rate, Resting Heart Rate
 * - Steps, Distance Walking/Running
 * - Blood Oxygen (SpO₂)
 * - Blood Pressure (Systolic/Diastolic)
 * - Blood Glucose
 * - Weight, Height, BMI
 * - Sleep Analysis
 * - Active Energy Burned
 */

import { Platform } from 'react-native';

// ── Types ──
export interface HealthSample {
  value: number;
  unit: string;
  startDate: string;
  endDate: string;
  sourceName?: string;
}

export interface HealthSyncResult {
  dataType: string;
  samples: HealthSample[];
  latestValue?: number;
  unit: string;
}

export interface HealthPermissionStatus {
  read: boolean;
  write: boolean;
}

export type HealthDataTypeId =
  | 'heart_rate'
  | 'resting_heart_rate'
  | 'steps'
  | 'blood_oxygen'
  | 'blood_pressure'
  | 'blood_glucose'
  | 'weight'
  | 'sleep'
  | 'active_energy'
  | 'distance';

export interface HealthDataTypeConfig {
  id: HealthDataTypeId;
  label: string;
  unit: string;
  healthKitType: string;
  description: string;
}

export const HEALTH_DATA_TYPES: HealthDataTypeConfig[] = [
  { id: 'heart_rate', label: 'Heart Rate', unit: 'bpm', healthKitType: 'HeartRate', description: 'Continuous & resting HR' },
  { id: 'resting_heart_rate', label: 'Resting Heart Rate', unit: 'bpm', healthKitType: 'RestingHeartRate', description: 'Resting heart rate trend' },
  { id: 'steps', label: 'Steps', unit: 'steps', healthKitType: 'StepCount', description: 'Daily step count' },
  { id: 'blood_oxygen', label: 'Blood Oxygen', unit: '%', healthKitType: 'OxygenSaturation', description: 'SpO₂ readings' },
  { id: 'blood_pressure', label: 'Blood Pressure', unit: 'mmHg', healthKitType: 'BloodPressureSystolic', description: 'Systolic & diastolic' },
  { id: 'blood_glucose', label: 'Blood Glucose', unit: 'mmol/L', healthKitType: 'BloodGlucose', description: 'Fasting & random glucose' },
  { id: 'weight', label: 'Weight', unit: 'kg', healthKitType: 'Weight', description: 'Body weight tracking' },
  { id: 'sleep', label: 'Sleep', unit: 'hrs', healthKitType: 'SleepAnalysis', description: 'Sleep stages & duration' },
  { id: 'active_energy', label: 'Active Calories', unit: 'kcal', healthKitType: 'ActiveEnergyBurned', description: 'Calories burned through activity' },
  { id: 'distance', label: 'Distance', unit: 'km', healthKitType: 'DistanceWalkingRunning', description: 'Walking & running distance' },
];

// ── HealthKit wrapper ──
let AppleHealthKit: any = null;

function getHealthKit() {
  if (Platform.OS !== 'ios') return null;
  if (!AppleHealthKit) {
    try {
      AppleHealthKit = require('react-native-health').default;
    } catch {
      return null;
    }
  }
  return AppleHealthKit;
}

const READ_PERMISSIONS = [
  'HeartRate', 'RestingHeartRate', 'StepCount', 'OxygenSaturation',
  'BloodPressureSystolic', 'BloodPressureDiastolic', 'BloodGlucose',
  'Weight', 'Height', 'BodyMassIndex', 'SleepAnalysis',
  'ActiveEnergyBurned', 'DistanceWalkingRunning',
];

const WRITE_PERMISSIONS = [
  'Weight', 'BloodGlucose',
];

/**
 * Initialize HealthKit and request permissions.
 * Returns true if authorized, false otherwise.
 */
export async function initializeHealthKit(): Promise<boolean> {
  const hk = getHealthKit();
  if (!hk) return false;

  return new Promise((resolve) => {
    const options = {
      permissions: {
        read: READ_PERMISSIONS,
        write: WRITE_PERMISSIONS,
      },
    };

    hk.initHealthKit(options, (err: any) => {
      if (err) {
        console.warn('[HealthKit] Init error:', err);
        resolve(false);
      } else {
        resolve(true);
      }
    });
  });
}

/**
 * Check if HealthKit is available on this device.
 */
export function isHealthKitAvailable(): boolean {
  if (Platform.OS !== 'ios') return false;
  const hk = getHealthKit();
  return !!hk;
}

/**
 * Get latest samples for a specific data type.
 */
export async function getHealthSamples(
  typeId: HealthDataTypeId,
  days: number = 7,
): Promise<HealthSample[]> {
  const hk = getHealthKit();
  if (!hk) return [];

  const config = HEALTH_DATA_TYPES.find(d => d.id === typeId);
  if (!config) return [];

  const startDate = new Date();
  startDate.setDate(startDate.getDate() - days);

  return new Promise((resolve) => {
    const options = {
      startDate: startDate.toISOString(),
      endDate: new Date().toISOString(),
      ascending: false,
      limit: 100,
    };

    // Map type IDs to HealthKit getter functions
    const getterMap: Record<string, string> = {
      heart_rate: 'getHeartRateSamples',
      resting_heart_rate: 'getRestingHeartRate',
      steps: 'getDailyStepCountSamples',
      blood_oxygen: 'getOxygenSaturationSamples',
      blood_pressure: 'getBloodPressureSamples',
      blood_glucose: 'getBloodGlucoseSamples',
      weight: 'getWeightSamples',
      sleep: 'getSleepSamples',
      active_energy: 'getActiveEnergyBurned',
      distance: 'getDailyDistanceWalkingRunningSamples',
    };

    const getter = getterMap[typeId];
    if (!getter || !hk[getter]) {
      resolve([]);
      return;
    }

    hk[getter](options, (err: any, results: any[]) => {
      if (err || !results) {
        resolve([]);
        return;
      }

      resolve(results.map((r: any) => ({
        value: r.value,
        unit: config.unit,
        startDate: r.startDate,
        endDate: r.endDate,
        sourceName: r.sourceName,
      })));
    });
  });
}

/**
 * Get today's step count.
 */
export async function getTodaysSteps(): Promise<number> {
  const hk = getHealthKit();
  if (!hk) return 0;

  return new Promise((resolve) => {
    hk.getStepCount(
      { date: new Date().toISOString() },
      (err: any, result: any) => {
        if (err) resolve(0);
        else resolve(result?.value || 0);
      },
    );
  });
}

/**
 * Get latest heart rate.
 */
export async function getLatestHeartRate(): Promise<number | null> {
  const samples = await getHealthSamples('heart_rate', 1);
  return samples.length > 0 ? Math.round(samples[0].value) : null;
}

/**
 * Get latest weight.
 */
export async function getLatestWeight(): Promise<number | null> {
  const samples = await getHealthSamples('weight', 30);
  return samples.length > 0 ? Math.round(samples[0].value * 10) / 10 : null;
}

/**
 * Sync all enabled data types and return results.
 */
export async function syncAllHealthData(
  enabledTypes: HealthDataTypeId[],
  days: number = 7,
): Promise<HealthSyncResult[]> {
  const results: HealthSyncResult[] = [];

  for (const typeId of enabledTypes) {
    const config = HEALTH_DATA_TYPES.find(d => d.id === typeId);
    if (!config) continue;

    const samples = await getHealthSamples(typeId, days);
    results.push({
      dataType: typeId,
      samples,
      latestValue: samples.length > 0 ? samples[0].value : undefined,
      unit: config.unit,
    });
  }

  return results;
}
