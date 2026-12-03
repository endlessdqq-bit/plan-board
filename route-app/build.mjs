import {build} from 'esbuild';
await build({entryPoints:['main.tsx'],bundle:true,minify:true,jsx:'automatic',outfile:'../route-assets/app.js',define:{'process.env.NODE_ENV':'"production"'},target:['es2020'],legalComments:'none'});
