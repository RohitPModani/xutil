import { Activity, ArrowLeftRight, Braces, Calculator, CalendarDays, CodeXml, FileArchive, FileText, FlaskConical, Gamepad2, Globe, House, Image, KeyRound, Mic, Network, Palette, Ruler, Sigma, Type, Wallet, type LucideIcon } from 'lucide-react';
import type { CategoryId } from '../data/tools';

export const categoryIcon: Record<CategoryId, LucideIcon> = {
  calc: Calculator, finance: Wallet, health: Activity, home: House, time: CalendarDays, units: Ruler,
  math: Sigma, science: FlaskConical,
  pdf: FileText, image: Image, device: Mic, files: FileArchive, design: Palette,
  text: Type, fun: Gamepad2,
  json: Braces, code: CodeXml, encode: ArrowLeftRight, crypto: KeyRound, web: Globe, reference: Network,
};
