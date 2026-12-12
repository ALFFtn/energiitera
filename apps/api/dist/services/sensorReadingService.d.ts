import { buildingSensorReadings } from '../db/schema';
interface SensorData {
    voltage_r?: number;
    voltage_s?: number;
    voltage_t?: number;
    current_r?: number;
    current_s?: number;
    current_t?: number;
    power?: number;
    power_factor?: number;
    frequency?: number;
    temperature?: number;
    energy?: number;
    energy_import?: number;
    energy_export?: number;
    thd_v?: number;
    thd_i?: number;
}
export declare function saveSensorReading(buildingCode: string, sensorId: string, data: SensorData): Promise<void>;
export declare function flushSensorReadings(): Promise<number>;
export declare function getSensorReadings(buildingId: string, options?: {
    startDate?: Date;
    endDate?: Date;
    limit?: number;
}): Promise<typeof buildingSensorReadings.$inferSelect[]>;
export declare function getSensorReadingsInRange(buildingId: string, startDate: Date, endDate: Date, limit?: number): Promise<typeof buildingSensorReadings.$inferSelect[]>;
export declare function getSensorReadingsBucketed(buildingId: string, startDate: Date, endDate: Date, bucketSeconds: number): Promise<Array<{
    timestamp: Date;
    voltageR: string | null;
    voltageS: string | null;
    voltageT: string | null;
    currentR: string | null;
    currentS: string | null;
    currentT: string | null;
    power: string | null;
    powerFactor: string | null;
    frequency: string | null;
    temperature: string | null;
    thdVoltage: string | null;
    thdCurrent: string | null;
    energy: string | null;
    energyImport: string | null;
    energyExport: string | null;
}>>;
export declare function getLatestSensorReading(buildingId: string): Promise<typeof buildingSensorReadings.$inferSelect | null>;
export declare function getAllLatestReadings(): Promise<Array<{
    buildingId: string;
    buildingCode: string;
    reading: typeof buildingSensorReadings.$inferSelect;
}>>;
export declare function exportReadingsAsCSV(buildingId: string, startDate?: Date, endDate?: Date): Promise<string[][]>;
export {};
//# sourceMappingURL=sensorReadingService.d.ts.map