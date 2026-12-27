const onShorts = () => location.pathname.startsWith('/shorts/');
// Both players can exist at once, with the unused one hidden
const getPlayer = () => document.querySelector(onShorts() ? '#shorts-player' : '#movie_player');
const getVideo = () => getPlayer()?.querySelector('video');
