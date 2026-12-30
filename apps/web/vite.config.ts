import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  build: {
    rolldownOptions: {
      output: {
        // المكتبات المشتركة في ملفين بدل عشرات الملفات الصغيرة: كل ملف رحلة كاملة إلى الخادم، وهذا ما يبطئ الصفحات على الشبكات البطيئة.
        codeSplitting: {
          groups: [
            // نظام الترجمة في ملف مستقل يُحمَّل قبل غيره: ينتظر ملف اللغة، فلا يجوز أن يدخل في ملف يستورد منه.
            { name: 'i18n', test: /[\\/]node_modules[\\/](\.pnpm[\\/])?i18next|[\\/]src[\\/]i18n[\\/](index\.ts|locales[\\/]ar[\\/](common|nav|auth|account|api)\.json)|vite[\\/]preload-helper/, priority: 4 },
            { name: 'react', test: /node_modules[\\/](react|react-dom|react-router|react-router-dom|scheduler)[\\/]/, priority: 3 },
            { name: 'ui', test: /node_modules[\\/](@mui|@emotion|stylis|@popperjs|react-transition-group)[\\/]/, minShareCount: 3, priority: 2 },
            { name: 'shared', test: /[\\/]src[\\/](api|components|utils|theme)[\\/]/, minShareCount: 6, priority: 1 },
          ],
        },
      },
    },
  },
})
