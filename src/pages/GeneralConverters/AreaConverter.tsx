import UnitConverter from './UnitConverter';
import { linearConvert } from '../../utils/units';

type AreaUnit = 'm2' | 'km2' | 'ft2' | 'yd2' | 'acre' | 'hectare' | 'mm2' | 'cm2' | 'in2' | 'mi2';

const UNITS: { value: AreaUnit; label: string }[] = [
  { value: 'm2', label: 'Square Meters (m²)' },
  { value: 'km2', label: 'Square Kilometers (km²)' },
  { value: 'ft2', label: 'Square Feet (ft²)' },
  { value: 'yd2', label: 'Square Yards (yd²)' },
  { value: 'acre', label: 'Acres' },
  { value: 'hectare', label: 'Hectares' },
  { value: 'mm2', label: 'Square Millimeters (mm²)' },
  { value: 'cm2', label: 'Square Centimeters (cm²)' },
  { value: 'in2', label: 'Square Inches (in²)' },
  { value: 'mi2', label: 'Square Miles (mi²)' },
];

const UNIT_TO_SQUARE_METERS: Record<AreaUnit, number> = {
  m2: 1,
  km2: 1_000_000,
  ft2: 0.09290304,
  yd2: 0.83612736,
  acre: 4046.8564224,
  hectare: 10_000,
  mm2: 1e-6,
  cm2: 1e-4,
  in2: 0.00064516,
  mi2: 2_589_988.110336,
};

export default function AreaConverter() {
  return <UnitConverter id="area" defaultValue="1" defaultUnit="km2" units={UNITS} validationMessage="Area must be greater than zero." convert={linearConvert(UNIT_TO_SQUARE_METERS)} />;
}
