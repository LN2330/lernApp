import React, { useState } from 'react';
import {
  Atom,
  BookOpen,
  Calculator,
  Compass,
  FlaskConical,
  Globe,
  Landmark,
  Languages,
  Leaf,
  Music,
  Palette,
  PenTool,
} from 'lucide-react';
import { AvatarKey } from '../types';

export const HERO_BANNER_SRC = '/src/assets/images/campus_study_hero_1797702711116.jpg';
export const AVATAR_SRCS: Record<AvatarKey, string> = {
  fox: '/src/assets/images/avatar_fox_learner_1797702712415.jpg',
  owl: '/src/assets/images/avatar_owl_learner_1797702711150.jpg',
};

export const SubjectIcon: React.FC<{ icon: string; className?: string }> = ({
  icon,
  className = 'w-5 h-5',
}) => {
  switch (icon) {
    case 'book-open':
      return <BookOpen className={className} />;
    case 'languages':
      return <Languages className={className} />;
    case 'calculator':
      return <Calculator className={className} />;
    case 'atom':
      return <Atom className={className} />;
    case 'leaf':
      return <Leaf className={className} />;
    case 'landmark':
      return <Landmark className={className} />;
    case 'globe':
      return <Globe className={className} />;
    case 'flask':
      return <FlaskConical className={className} />;
    case 'music':
      return <Music className={className} />;
    case 'palette':
      return <Palette className={className} />;
    case 'pen':
      return <PenTool className={className} />;
    default:
      return <Compass className={className} />;
  }
};

export const ChildAvatar: React.FC<{
  avatarKey: AvatarKey;
  firstName: string;
  size?: 'sm' | 'md' | 'lg';
}> = ({ avatarKey, firstName, size = 'md' }) => {
  const [imgError, setImgError] = useState(false);
  const dims =
    size === 'sm' ? 'w-10 h-10 text-sm' : size === 'lg' ? 'w-20 h-20 text-2xl' : 'w-12 h-12 text-base';
  const initial = (firstName || 'K').slice(0, 1).toUpperCase();

  if (imgError) {
    return (
      <div
        className={`${dims} rounded-full flex items-center justify-center font-display font-bold shrink-0 ${
          avatarKey === 'fox'
            ? 'bg-sky-100 text-sky-900 dark:bg-sky-900/40 dark:text-sky-200'
            : 'bg-emerald-100 text-emerald-900 dark:bg-emerald-900/40 dark:text-emerald-200'
        }`}
        aria-label={firstName}
      >
        {initial}
      </div>
    );
  }

  return (
    <img
      src={AVATAR_SRCS[avatarKey] || AVATAR_SRCS.fox}
      alt={`Profilbild von ${firstName}`}
      referrerPolicy="no-referrer"
      onError={() => setImgError(true)}
      className={`${dims} rounded-full object-cover border border-slate-200 dark:border-slate-700 shrink-0`}
    />
  );
};
