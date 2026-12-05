// Drawn category icons from the Stitch design. `tile` is the grid version, `small` the feature-card version.
// Shared by the menu page, the admin portal and the server (which validates icon names against it).
export const ICONS = {
  tea: {
    label: 'Tea',
    emoji: '☕',
    tile: '<path d="M26 12C26 8 28 6 26 2" stroke="#D97706" stroke-dasharray="2 3" stroke-linecap="round" stroke-width="2.2"></path><path d="M34 14C34 9 36 7 34 3" stroke="#D97706" stroke-dasharray="2 3" stroke-linecap="round" stroke-width="2.2"></path><path d="M42 12C42 8 44 6 42 2" stroke="#D97706" stroke-dasharray="2 3" stroke-linecap="round" stroke-width="2.2"></path><path d="M20 18H44L40 50C39.6 53 37 55 34 55H30C27 55 24.4 53 24 50L20 18Z" fill="#FDE68A" stroke="#1A1816" stroke-linejoin="round" stroke-width="2.5"></path><path d="M22 25H42L39.5 48C39.2 50.5 37.2 52 34.5 52H29.5C26.8 52 24.8 50.5 24.5 48L22 25Z" fill="#C25E00"></path><ellipse cx="32" cy="25" fill="#E2872B" rx="10" ry="2.5"></ellipse><ellipse cx="32" cy="18" fill="#FEF3C7" rx="12" ry="2.5" stroke="#1A1816" stroke-width="2.5"></ellipse><rect fill="#1A1816" height="3" rx="1.5" width="14" x="25" y="54"></rect>',
    small: '<path d="M26 12C26 8 28 6 26 2" stroke="#D97706" stroke-width="2" stroke-linecap="round"/><path d="M38 12C38 8 40 6 38 2" stroke="#D97706" stroke-width="2" stroke-linecap="round"/><path d="M20 18H44L40 50C39.6 53 37 55 34 55H30C27 55 24.4 53 24 50L20 18Z" fill="#FDE68A" stroke="#1A1816" stroke-width="2.2"/><path d="M22 25H42L39.5 48C39.2 50.5 37.2 52 34.5 52H29.5C26.8 52 24.8 50.5 24.5 48L22 25Z" fill="#C25E00"/><ellipse cx="32" cy="18" rx="12" ry="2.5" fill="#FEF3C7" stroke="#1A1816" stroke-width="2"/>',
  },
  coffee: {
    label: 'Coffee',
    emoji: '☕',
    tile: '<path d="M30 11C29 8 32 6 31 2" stroke="#B45309" stroke-linecap="round" stroke-width="2"></path><path d="M36 10C35 7 38 5 37 1" stroke="#B45309" stroke-linecap="round" stroke-width="2"></path><path d="M12 42C12 42 16 58 32 58C48 58 52 42 52 42H12Z" fill="#F59E0B" stroke="#1A1816" stroke-linejoin="round" stroke-width="2.5"></path><ellipse cx="32" cy="42" fill="#FBBF24" rx="20" ry="4" stroke="#1A1816" stroke-width="2.5"></ellipse><path d="M22 18H42L39 44H25L22 18Z" fill="#F59E0B" stroke="#1A1816" stroke-linejoin="round" stroke-width="2.5"></path><path d="M23 23H41L38.5 42H25.5L23 23Z" fill="#582C0E"></path><ellipse cx="32" cy="18" fill="#FDE68A" rx="10" ry="3.5" stroke="#1A1816" stroke-width="2"></ellipse>',
    small: '<path d="M32 10C31 7 34 5 33 2" stroke="#B45309" stroke-width="2" stroke-linecap="round"/><path d="M14 42C14 42 18 56 32 56C46 56 50 42 50 42H14Z" fill="#F59E0B" stroke="#1A1816" stroke-width="2.2"/><ellipse cx="32" cy="42" rx="18" ry="3.5" fill="#FBBF24" stroke="#1A1816" stroke-width="2.2"/><path d="M23 20H41L38 44H26L23 20Z" fill="#F59E0B" stroke="#1A1816" stroke-width="2.2"/><ellipse cx="32" cy="20" rx="9" ry="3" fill="#FDE68A" stroke="#1A1816" stroke-width="1.8"/>',
  },
  juices: {
    label: 'Juices',
    emoji: '🥤',
    tile: '<path d="M38 4L34 22" stroke="#EF4444" stroke-linecap="round" stroke-width="3"></path><path d="M20 20L25 54C25.5 56.5 27.5 58 30 58H34C36.5 58 38.5 56.5 39 54L44 20H20Z" fill="#F97316" stroke="#1A1816" stroke-linejoin="round" stroke-width="2.5"></path><ellipse cx="32" cy="20" fill="#FED7AA" rx="12" ry="2.5" stroke="#1A1816" stroke-width="2.5"></ellipse><circle cx="44" cy="18" fill="#FACC15" r="8" stroke="#1A1816" stroke-width="2"></circle><circle cx="44" cy="18" fill="#FEF08A" r="6"></circle>',
    small: '<path d="M38 4L34 22" stroke="#EF4444" stroke-width="2.8" stroke-linecap="round"/><path d="M20 20L25 54C25.5 56.5 27.5 58 30 58H34C36.5 58 38.5 56.5 39 54L44 20H20Z" fill="#F97316" stroke="#1A1816" stroke-width="2.2"/><circle cx="44" cy="18" r="7" fill="#FACC15" stroke="#1A1816" stroke-width="1.8"/><circle cx="44" cy="18" r="5" fill="#FEF08A"/>',
  },
  snacks: {
    label: 'Snacks',
    emoji: '🥪',
    tile: '<path d="M32 10L12 48C11 50 12.5 53 15 53H49C51.5 53 53 50 52 48L32 10Z" fill="#F59E0B" stroke="#1A1816" stroke-linejoin="round" stroke-width="2.5"></path><path d="M32 12V48" stroke="#D97706" stroke-linecap="round" stroke-linejoin="round" stroke-width="2"></path><circle cx="32" cy="8" fill="#16A34A" r="3" stroke="#1A1816" stroke-width="1.2"></circle>',
    small: '<path d="M32 10L14 48C13 50 14.5 53 17 53H47C49.5 53 51 50 50 48L32 10Z" fill="#F59E0B" stroke="#1A1816" stroke-width="2.2"/><path d="M32 12V48" stroke="#D97706" stroke-width="1.8"/><circle cx="32" cy="8" r="2.5" fill="#16A34A"/>',
  },
  mojitos: {
    label: 'Mojitos',
    emoji: '🍹',
    tile: '<path d="M22 16H42L39 54H25L22 16Z" fill="#67E8F9" stroke="#1A1816" stroke-width="2.2"></path><circle cx="28" cy="28" fill="#22D3EE" r="4"></circle><path d="M36 8L34 20" stroke="#0284C7" stroke-width="2.5"></path>',
    small: '<path d="M22 16H42L39 54H25L22 16Z" fill="#67E8F9" stroke="#1A1816" stroke-width="2.2"/><circle cx="28" cy="28" r="4" fill="#22D3EE"/><path d="M36 8L34 20" stroke="#0284C7" stroke-width="2.5"/>',
  },
  shakes: {
    label: 'Shakes',
    emoji: '🥛',
    tile: '<path d="M24 22H40L37 54H27L24 22Z" fill="#F472B6" stroke="#1A1816" stroke-width="2.2"></path><path d="M22 22C22 16 32 12 32 12C32 12 42 16 42 22Z" fill="#FDF2F8" stroke="#1A1816" stroke-width="2"></path><circle cx="32" cy="11" fill="#DC2626" r="3"></circle>',
    small: '<path d="M24 22H40L37 54H27L24 22Z" fill="#F472B6" stroke="#1A1816" stroke-width="2.2"/><path d="M22 22C22 16 32 12 32 12C32 12 42 16 42 22Z" fill="#FDF2F8" stroke="#1A1816" stroke-width="2"/><circle cx="32" cy="11" r="3" fill="#DC2626"/>',
  },
  momos: {
    label: 'Momos',
    emoji: '🥟',
    tile: '<path d="M16 38C16 26 24 20 32 20C40 20 48 26 48 38C48 46 40 48 32 48C24 48 16 46 16 38Z" fill="#FEF3C7" stroke="#1A1816" stroke-width="2.2"></path><path d="M32 20V32" stroke="#D97706" stroke-width="1.8"></path>',
    small: '<path d="M16 38C16 26 24 20 32 20C40 20 48 26 48 38C48 46 40 48 32 48C24 48 16 46 16 38Z" fill="#FEF3C7" stroke="#1A1816" stroke-width="2.2"/><path d="M32 20V32" stroke="#D97706" stroke-width="1.8"/>',
  },
  burgers: {
    label: 'Burgers',
    emoji: '🍔',
    tile: '<path d="M16 28C16 18 24 16 32 16C40 16 48 18 48 28H16Z" fill="#F59E0B" stroke="#1A1816" stroke-width="2.2"></path><rect fill="#16A34A" height="4" rx="2" width="36" x="14" y="32"></rect><rect fill="#78350F" height="5" rx="2.5" width="36" x="14" y="38"></rect><path d="M16 46C16 51 24 52 32 52C40 52 48 51 48 46H16Z" fill="#F59E0B" stroke="#1A1816" stroke-width="2.2"></path>',
    small: '<path d="M16 28C16 18 24 16 32 16C40 16 48 18 48 28H16Z" fill="#F59E0B" stroke="#1A1816" stroke-width="2.2"/><rect x="14" y="32" width="36" height="4" fill="#16A34A" rx="2"/><rect x="14" y="38" width="36" height="5" fill="#78350F" rx="2.5"/><path d="M16 46C16 51 24 52 32 52C40 52 48 51 48 46H16Z" fill="#F59E0B" stroke="#1A1816" stroke-width="2.2"/>',
  },
};
