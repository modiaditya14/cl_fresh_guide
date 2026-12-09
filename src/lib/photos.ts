/**
 * Campus photographs. All from Wikimedia Commons, openly licensed, credit required.
 * The files live in src/assets/photos/ (see the README there). Astro resizes them
 * at build time, so phones download small versions.
 *
 * CC BY-SA 4.0 and CC BY 4.0 both need the credit to stay visible near the photo.
 * Do not recolour or crop-and-combine them without checking the licence.
 */
import type { ImageMetadata } from 'astro';
import electrical from '../assets/photos/electrical-engineering.jpg';
import gymkhana from '../assets/photos/gymkhana.jpg';
import campus from '../assets/photos/campus-panorama.jpg';

export type Photo = { img: ImageMetadata; alt: string; title: string; credit: string; licence: string; page: string };

const page = (file: string) => `https://commons.wikimedia.org/wiki/File:${file}`;

export const PHOTOS = {
  electrical: {
    img: electrical,
    alt: 'The Department of Electrical Engineering building at IIT (BHU), seen from the front',
    title: 'Department of Electrical Engineering', credit: 'Kuber Patel, Rosehub', licence: 'CC BY-SA 4.0',
    page: page('Dept_of_Electrical_Engineering_IIT-BHU.jpg'),
  },
  gymkhana: {
    img: gymkhana,
    alt: 'The Gymkhana building at IIT (BHU)',
    title: 'Gymkhana', credit: 'Kuber Patel, Rosehub', licence: 'CC BY-SA 4.0',
    page: page('IIT_BHU_Gymkhana.jpg'),
  },
  campus: {
    img: campus,
    alt: 'A wide view across the IIT (BHU) campus in Varanasi',
    title: 'IIT (BHU) Varanasi', credit: 'Rosehubwiki', licence: 'CC BY 4.0',
    page: page('IIT_BHU_Varanasi.jpg'),
  },
} satisfies Record<string, Photo>;
