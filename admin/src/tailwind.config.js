module.exports = {
  content: [__dirname + '/../index.html', __dirname + '/../app.js'],
  theme: { extend: { fontFamily: { sans: ['Hoffman Sans', 'system-ui', 'sans-serif'] } } },
  plugins: [require('daisyui')],
  daisyui: {
    logs: false, base: true, styled: true, utils: true,
    themes: [{ hoffman: {
      'color-scheme': 'light',
      primary: '#625EFF', 'primary-content': '#ffffff',
      secondary: '#EEEDFF', 'secondary-content': '#3F3BD9',
      accent: '#625EFF', 'accent-content': '#ffffff',
      neutral: '#0A0A0A', 'neutral-content': '#ffffff',
      'base-100': '#ffffff', 'base-200': '#F3F2F7', 'base-300': '#E2E1EA', 'base-content': '#0A0A0A',
      info: '#625EFF', success: '#16A34A', 'success-content': '#ffffff', warning: '#F59E0B', error: '#DC2626', 'error-content': '#ffffff',
      '--rounded-box': '1.25rem', '--rounded-btn': '9999px', '--rounded-badge': '9999px',
      '--btn-focus-scale': '0.97', '--border-btn': '0px', '--tab-radius': '9999px', '--animation-btn': '0.2s'
    } }]
  }
};
