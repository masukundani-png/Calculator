import { CalcDecimal, formatDecimal } from './decimalEngine.ts';

export interface UnitDef {
  id: string;
  label: string;
  symbol: string;
  toBase: (v: string) => InstanceType<typeof CalcDecimal>;
  fromBase: (v: InstanceType<typeof CalcDecimal>) => InstanceType<typeof CalcDecimal>;
}

const linear = (id: string, label: string, symbol: string, factor: string): UnitDef => ({
  id,
  label,
  symbol,
  toBase: (v) => new CalcDecimal(v).mul(factor),
  fromBase: (v) => v.div(factor),
});

export interface UnitCategory {
  id: string;
  label: string;
  units: UnitDef[];
  defaultFrom: string;
  defaultTo: string;
}

export const UNIT_CATEGORIES: UnitCategory[] = [
  {
    id: 'length',
    label: 'Length',
    defaultFrom: 'km',
    defaultTo: 'mi',
    units: [
      linear('nm', 'Nanometre', 'nm', '1e-9'),
      linear('um', 'Micrometre', 'μm', '1e-6'),
      linear('mm', 'Millimetre', 'mm', '0.001'),
      linear('cm', 'Centimetre', 'cm', '0.01'),
      linear('m', 'Metre', 'm', '1'),
      linear('km', 'Kilometre', 'km', '1000'),
      linear('in', 'Inch', 'in', '0.0254'),
      linear('ft', 'Foot', 'ft', '0.3048'),
      linear('yd', 'Yard', 'yd', '0.9144'),
      linear('mi', 'Mile', 'mi', '1609.344'),
      linear('nmi', 'Nautical mile', 'nmi', '1852'),
    ],
  },
  {
    id: 'mass',
    label: 'Mass',
    defaultFrom: 'kg',
    defaultTo: 'lb',
    units: [
      linear('mg', 'Milligram', 'mg', '1e-6'),
      linear('g', 'Gram', 'g', '0.001'),
      linear('kg', 'Kilogram', 'kg', '1'),
      linear('t', 'Metric tonne', 't', '1000'),
      linear('oz', 'Ounce', 'oz', '0.028349523125'),
      linear('lb', 'Pound', 'lb', '0.45359237'),
    ],
  },
  {
    id: 'temperature',
    label: 'Temperature',
    defaultFrom: 'c',
    defaultTo: 'f',
    units: [
      {
        id: 'c',
        label: 'Celsius',
        symbol: '°C',
        toBase: (v) => new CalcDecimal(v).plus('273.15'),
        fromBase: (v) => v.minus('273.15'),
      },
      {
        id: 'f',
        label: 'Fahrenheit',
        symbol: '°F',
        toBase: (v) => new CalcDecimal(v).minus(32).mul(5).div(9).plus('273.15'),
        fromBase: (v) => v.minus('273.15').mul(9).div(5).plus(32),
      },
      {
        id: 'k',
        label: 'Kelvin',
        symbol: 'K',
        toBase: (v) => new CalcDecimal(v),
        fromBase: (v) => v,
      },
      {
        id: 'r',
        label: 'Rankine',
        symbol: '°R',
        toBase: (v) => new CalcDecimal(v).mul(5).div(9),
        fromBase: (v) => v.mul(9).div(5),
      },
    ],
  },
  {
    id: 'time',
    label: 'Time',
    defaultFrom: 'h',
    defaultTo: 's',
    units: [
      linear('ns', 'Nanosecond', 'ns', '1e-9'),
      linear('us', 'Microsecond', 'μs', '1e-6'),
      linear('ms', 'Millisecond', 'ms', '0.001'),
      linear('s', 'Second', 's', '1'),
      linear('min', 'Minute', 'min', '60'),
      linear('h', 'Hour', 'h', '3600'),
      linear('d', 'Day', 'd', '86400'),
      linear('wk', 'Week', 'wk', '604800'),
      linear('yr', 'Year (365d)', 'yr', '31536000'),
    ],
  },
  {
    id: 'energy',
    label: 'Energy',
    defaultFrom: 'kwh',
    defaultTo: 'mj',
    units: [
      linear('j', 'Joule', 'J', '1'),
      linear('kj', 'Kilojoule', 'kJ', '1000'),
      linear('mj', 'Megajoule', 'MJ', '1e6'),
      linear('cal', 'Calorie', 'cal', '4.184'),
      linear('kcal', 'Kilocalorie', 'kcal', '4184'),
      linear('wh', 'Watt-hour', 'Wh', '3600'),
      linear('kwh', 'Kilowatt-hour', 'kWh', '3.6e6'),
      linear('ev', 'Electronvolt', 'eV', '1.602176634e-19'),
      linear('btu', 'BTU', 'BTU', '1055.05585262'),
    ],
  },
  {
    id: 'pressure',
    label: 'Pressure',
    defaultFrom: 'atm',
    defaultTo: 'kpa',
    units: [
      linear('pa', 'Pascal', 'Pa', '1'),
      linear('kpa', 'Kilopascal', 'kPa', '1000'),
      linear('mpa', 'Megapascal', 'MPa', '1e6'),
      linear('bar', 'Bar', 'bar', '100000'),
      linear('atm', 'Atmosphere', 'atm', '101325'),
      linear('psi', 'PSI', 'psi', '6894.757293168'),
      linear('mmhg', 'mmHg', 'mmHg', '133.322387415'),
    ],
  },
  {
    id: 'speed',
    label: 'Speed',
    defaultFrom: 'kmh',
    defaultTo: 'ms',
    units: [
      linear('ms', 'Metres / second', 'm/s', '1'),
      linear('kmh', 'Kilometres / hour', 'km/h', String(1 / 3.6)),
      linear('mph', 'Miles / hour', 'mph', '0.44704'),
      linear('kn', 'Knot', 'kn', String(1852 / 3600)),
      linear('mach', 'Mach (sea level)', 'Ma', '340.29'),
    ],
  },
  {
    id: 'data',
    label: 'Data',
    defaultFrom: 'gb',
    defaultTo: 'gib',
    units: [
      linear('b', 'Bit', 'b', '0.125'),
      linear('B', 'Byte', 'B', '1'),
      linear('kb', 'Kilobyte (10³)', 'KB', '1000'),
      linear('mb', 'Megabyte (10⁶)', 'MB', '1e6'),
      linear('gb', 'Gigabyte (10⁹)', 'GB', '1e9'),
      linear('tb', 'Terabyte (10¹²)', 'TB', '1e12'),
      linear('kib', 'Kibibyte (2¹⁰)', 'KiB', '1024'),
      linear('mib', 'Mebibyte (2²⁰)', 'MiB', '1048576'),
      linear('gib', 'Gibibyte (2³⁰)', 'GiB', '1073741824'),
    ],
  },
  {
    id: 'angle',
    label: 'Angle',
    defaultFrom: 'deg',
    defaultTo: 'rad',
    units: [
      linear('deg', 'Degree', '°', '1'),
      linear('rad', 'Radian', 'rad', '57.2957795130823208768'),
      linear('grad', 'Gradian', 'grad', '0.9'),
      linear('turn', 'Turn', 'turn', '360'),
    ],
  },
];

export function convertUnitValue(
  raw: string,
  from: UnitDef,
  to: UnitDef,
  precision = 10,
): string {
  const trimmed = raw.trim();
  if (!trimmed || trimmed === '-' || trimmed === '.') return '';
  try {
    const base = from.toBase(trimmed);
    const converted = to.fromBase(base);
    return formatDecimal(converted, { precision }).text;
  } catch {
    return '';
  }
}
