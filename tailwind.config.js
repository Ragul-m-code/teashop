export default {
  content: ['./views/menu.html', './public/menu.js'],
  theme: {
    extend: {
      colors: {
        dinerYellow: '#FFBE00',
        dinerBlue: '#0047BA',
        parchment: '#FBF8F1',
        charcoal: '#1A1816',
        leatherDark: '#120A06',
        dinerRed: '#C5221F',
      },
      fontFamily: {
        heading: ['Oswald', 'sans-serif'],
        mono: ['Space Mono', 'monospace'],
      },
      boxShadow: {
        'card-sketch': '0 8px 0 #1A1816',
        'button-sketch': '0 4px 0 #1A1816',
      },
    },
  },
};
