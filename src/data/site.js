import {
  FaAmbulance, FaFaucet, FaBroom, FaUtensils, FaGraduationCap, FaPrayingHands, FaShieldAlt,
  FaDrumstickBite, FaRing, FaHeart, FaHandsHelping, FaHome, FaMedkit, FaTree, FaBook, FaUsers,
  FaMosque, FaTint, FaLightbulb, FaBus,
} from 'react-icons/fa';

import ambulance from '../assets/images/abmulance.png';
import water from '../assets/images/water.png';
import cleanliness from '../assets/images/cleanliness.png';
import food from '../assets/images/food.png';
import study from '../assets/images/studyfund.png';
import burial from '../assets/images/burial.png';
import sweepAlley from '../assets/images/image3.jpg';
import sweepShutters from '../assets/images/image9.jpg';
import streetLight from '../assets/images/image8.jpg';
import cameraSign from '../assets/images/image10.jpg';
import groupEvent from '../assets/images/image5.jpg';
import officeAward from '../assets/images/image4.jpg';
import awardOne from '../assets/images/image2.png';
import awardTwo from '../assets/images/pic1.png';
import officeVisit from '../assets/images/image1.png';
import dilnawaz from '../assets/team/dilnawaz.jpg';
import shabir from '../assets/team/shabirmehmood.jpg';
import saeed from '../assets/team/saeed.png';
import saad from '../assets/team/saad.jpeg';
import akhter from '../assets/team/akhter.png';
import { UPLOAD } from './schema';

// Bundled photos, referenced from content as 'asset:<name>'. Keys must match ASSET_KEYS in schema.js.
export const ASSETS = {
  ambulance, water, cleanliness, food, study, burial, sweepAlley, sweepShutters, streetLight, cameraSign,
  groupEvent, officeAward, awardOne, awardTwo, officeVisit, dilnawaz, shabir, saeed, saad, akhter,
};

// Keys must match ICONS in schema.js.
export const ICON_COMPONENTS = {
  ambulance: FaAmbulance, water: FaFaucet, broom: FaBroom, food: FaUtensils, education: FaGraduationCap,
  prayer: FaPrayingHands, shield: FaShieldAlt, meat: FaDrumstickBite, ring: FaRing, heart: FaHeart,
  hands: FaHandsHelping, home: FaHome, medical: FaMedkit, tree: FaTree, book: FaBook, users: FaUsers,
  mosque: FaMosque, drop: FaTint, light: FaLightbulb, bus: FaBus,
};

export const DEVELOPER = {
  name: 'Sharyar Khan',
  display: '0326-5652667',
  tel: '+923265652667',
  whatsapp: '923265652667',
};

// Fixed details. Phone numbers, email and social links are editable content (see useContent).
export const SITE = {
  name: 'Shinka Welfare Society',
  tagline: 'Empowering Communities, Enriching Lives',
  url: 'https://www.shinkawelfaresociety.com',
  founded: 2019,
};

// Page header photos stay fixed in code.
export const galleryImages = {
  sweepAlley, sweepShutters, streetLight, cameraSign, groupEvent, officeAward, awardOne, awardTwo, officeVisit,
};

export const NAV = [
  { name: 'Home', to: '/' },
  {
    name: 'About',
    submenu: [
      { name: 'About Us', to: '/about' },
      { name: 'Our Mission', to: '/mission' },
      { name: 'Our History', to: '/history' },
      { name: 'Our Team', to: '/team' },
    ],
  },
  { name: 'Services', to: '/service' },
  { name: 'Transparency', to: '/financial' },
  { name: 'Contact', to: '/contact' },
];

export function imageUrl(ref) {
  if (!ref) return null;
  if (ref.startsWith('asset:')) return ASSETS[ref.slice(6)] || null;
  const upload = UPLOAD.exec(ref);
  return upload ? '/api/content?image=' + upload[1] : null;
}

// 0300-1234567 -> +923001234567. Numbers already in international form keep their country code.
export function telNumber(number) {
  const digits = number.replace(/[^0-9]/g, '');
  if (number.trim().startsWith('+')) return '+' + digits;
  if (digits.startsWith('0')) return '+92' + digits.slice(1);
  return '+' + digits;
}

// Turns stored content (plain data) into what the pages render.
export function resolve(c) {
  const phones = c.contact.phones.map((p) => ({
    label: p.label,
    display: p.number,
    tel: telNumber(p.number),
    whatsapp: p.whatsapp ? telNumber(p.number).slice(1) : undefined,
  }));
  return {
    SITE: { ...SITE, ...c.contact, phones, whatsapp: phones.find((p) => p.whatsapp)?.whatsapp },
    SERVICES: c.services.map((s) => ({
      ...s,
      icon: ICON_COMPONENTS[s.icon] || FaHeart,
      image: imageUrl(s.image),
      gallery: (s.gallery || []).map(imageUrl).filter(Boolean),
    })),
    IMPACT: c.impact.map((i) => ({ suffix: '', ...i })),
    TEAM: c.team.map((m) => ({ name: m.name, title: m.title, img: imageUrl(m.photo) })),
    LEDGERS: c.ledgers,
    DONATION_ACCOUNTS: c.accounts,
    heroSlides: c.hero.map((h) => ({ image: imageUrl(h.image), caption: h.caption })),
    homeGallery: c.gallery.map((g) => ({
      image: imageUrl(g.image),
      alt: g.alt,
      span: g.wide ? 'md:col-span-2' : '',
    })),
  };
}
