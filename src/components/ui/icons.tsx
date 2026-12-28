import {
  Apple, Baby, Bike, Brain, Cake, Camera, Circle, Compass, Ear, Flower2, Footprints, Gift, GraduationCap, Hand, Heart,
  HeartHandshake, Home, Leaf, Lightbulb, MapPin, MessageCircle, Moon, Music, Palette, PawPrint, Plane, Puzzle, Repeat,
  Ruler, Shell, Smile, Sparkles, Sprout, Star, Stethoscope, Sun, Telescope, TreePine, Utensils, Waves, type LucideIcon,
} from 'lucide-react';

/** Registro curado de ícones disponíveis para categorias (evita importar todos os ícones). */
export const CATEGORY_ICONS: Record<string, LucideIcon> = {
  Apple, Baby, Bike, Brain, Cake, Camera, Circle, Compass, Ear, Flower2, Footprints, Gift, GraduationCap, Hand, Heart,
  HeartHandshake, Home, Leaf, Lightbulb, MapPin, MessageCircle, Moon, Music, Palette, PawPrint, Plane, Puzzle, Repeat,
  Ruler, Shell, Smile, Sparkles, Sprout, Star, Stethoscope, Sun, Telescope, TreePine, Utensils, Waves,
};

export function CategoryIcon({ name, className, style }: { name: string; className?: string; style?: React.CSSProperties }) {
  const Icon = CATEGORY_ICONS[name] ?? Sparkles;
  return <Icon className={className} style={style} aria-hidden />;
}
