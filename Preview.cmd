@echo off
cd /d "%~dp0"
echo Open http://127.0.0.1:4178/ in your browser. Press Ctrl+C to stop.
node --input-type=module -e "import {serve} from './tests/server.mjs';serve()"
pause
