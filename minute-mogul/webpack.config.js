const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const TerserPlugin = require('terser-webpack-plugin');
const CopyPlugin = require('copy-webpack-plugin');

module.exports = (env, argv) => {
  const isProduction = argv.mode === 'production';

  return {
    entry: './public/client.js',
    output: {
      filename: isProduction ? 'client.min.js' : 'client.dev.js',
      path: path.resolve(__dirname, 'public', 'dist'),
      clean: true,
      module: true
    },
    experiments: {
      outputModule: true
    },
    mode: isProduction ? 'production' : 'development',
    devtool: isProduction ? false : 'source-map',
    optimization: {
      minimize: isProduction,
      minimizer: [
        new TerserPlugin({
          terserOptions: {
            compress: {
              drop_console: true, // Always remove console.logs in production
              drop_debugger: true,
              pure_funcs: ['console.log', 'console.info', 'console.debug'],
              passes: 3, // Multiple compression passes
              unsafe: true, // Enable unsafe optimizations
              unsafe_comps: true,
              unsafe_math: true,
              unsafe_methods: true
            },
            mangle: {
              safari10: true,
              // Aggressive obfuscation in production
              keep_fnames: false,
              keep_classnames: false,
              // Mangle all properties
              properties: {
                regex: /^_/ // Only mangle properties starting with underscore for safety
              }
            },
            format: {
              comments: false,
              ecma: 5 // Use older JS version for better compatibility
            }
          }
        })
      ]
    },
    plugins: [
      // Copy other static files to dist folder and update script references
      new CopyPlugin({
        patterns: [
          {
            from: 'public/**/*.html',
            to: '[name][ext]',
            transform(content) {
              // Replace client.js with the webpack bundle filename
              const bundleName = isProduction ? 'client.min.js' : 'client.dev.js';
              return content.toString().replace('/client.js', `/${bundleName}`);
            }
          },
          {
            from: 'public',
            to: '.',
            globOptions: {
              ignore: ['**/*.html', '**/client.js', '**/dist/**', '**/models/**']
            }
          },
          // Hash 3D model files for cache busting
          {
            from: 'public/models/*.glb',
            to: 'models/[name].[contenthash:8].glb',
            noErrorOnMissing: true
          }
        ]
      }),
      // Custom plugin to hash 3D models and generate manifest
      {
        apply: (compiler) => {
          compiler.hooks.afterEmit.tap('Hash3DModels', (compilation) => {
            const modelsDir = path.join(__dirname, 'public', 'dist', 'models');
            const manifestPath = path.join(__dirname, 'public', 'dist', 'model-manifest.json');

            // Check if models directory exists
            if (!fs.existsSync(modelsDir)) {
              return;
            }

            const manifest = {};

            // Read all .glb files in the models directory
            const files = fs.readdirSync(modelsDir);

            files.forEach(file => {
              if (file.endsWith('.glb')) {
                const filePath = path.join(modelsDir, file);
                const originalName = path.basename(file, '.glb');

                // Extract the base name (e.g., "home_1" from "home_1.abc123.glb")
                const baseName = originalName.replace(/\.[a-f0-9]+$/, '');

                manifest[baseName] = `/models/${file}`;
              }
            });

            // Write the manifest file
            fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
          });
        }
      }
    ],
    resolve: {
      extensions: ['.js']
    }
  };
};
