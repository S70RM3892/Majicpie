import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// GitHub Pages のサブパスでも動くように相対パスで出力する
export default defineConfig({
  base: './',
  build: {
    // 変わりにくい部品（ライブラリ・牌のデータ）を別のファイルにして、更新のたびに全部を読み直さなくて済むようにする
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'vendor', test: /node_modules/ },
            { name: 'decks', test: /src[\\/]data[\\/]/ },
          ],
        },
      },
    },
  },
  plugins: [react()],
});
