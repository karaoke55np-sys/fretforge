// Service Worker Registration for FretForge

export async function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) {
    console.log('[SW] Service Worker not supported');
    return false;
  }

  try {
    const registration = await navigator.serviceWorker.register('/sw.js', {
      scope: '/'
    });
    
    console.log('[SW] Registered with scope:', registration.scope);
    
    // Check for updates
    registration.addEventListener('updatefound', () => {
      const newWorker = registration.installing;
      newWorker.addEventListener('statechange', () => {
        if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
          showUpdateToast();
        }
      });
    });
    
    return true;
  } catch (error) {
    console.error('[SW] Registration failed:', error);
    return false;
  }
}

function showUpdateToast() {
  const toast = document.createElement('div');
  toast.innerHTML = `
    <div style="position:fixed;bottom:20px;right:20px;background:#c8973f;color:#0d0b08;padding:12px 20px;border-radius:10px;font-family:system-ui;font-size:14px;font-weight:600;z-index:10000;box-shadow:0 4px 12px rgba(0,0,0,0.3);cursor:pointer">
      🔄 Update available — click to refresh
    </div>
  `;
  toast.onclick = () => window.location.reload();
  document.body.appendChild(toast);
  setTimeout(() => toast.remove(), 8000);
}