// outside screen: the data is handed over by the parent page (it reads it from the internet DB after login)
var D = null; try { D = (window.parent && window.parent !== window && window.parent.REMOTE && window.parent.REMOTE.ctData) || null; } catch (e) { }
