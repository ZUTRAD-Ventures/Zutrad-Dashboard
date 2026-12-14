# Frontend source

`src/` contains the merged React application source. The supplied archives did not include the frontend `package.json`, lockfile, public assets, or build configuration, so this folder is not independently buildable. Copy `src/` into the host frontend project and run that project's normal install/build process. Backend API base remains configurable through `REACT_APP_API_BASE`.
