/** @type {import('tailwindcss').Config} */
export default {
	content: ['./src/**/*.{html,js,svelte,ts}'],
	theme: {
		extend: {
			colors: {
				sage: {
					DEFAULT: '#A8C5A1',
					light: '#E8F0E6',
					dark: '#7BA374'
				},
				lavender: {
					DEFAULT: '#C5B8D9',
					light: '#F0EBF7',
					dark: '#9A8BB8'
				},
				blush: {
					DEFAULT: '#E8B4B8',
					light: '#FCF0F1',
					dark: '#D4949A'
				},
				peach: {
					DEFAULT: '#F5D5C8',
					light: '#FDF3EE',
					dark: '#E8B8A4'
				},
				cream: '#FDF8F3',
				charcoal: '#374151',
				'soft-gray': '#6B7280'
			},
			fontFamily: {
				sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif']
			}
		}
	},
	plugins: []
};
