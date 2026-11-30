import { initializeApp } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-app.js";
import {
  getAuth,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  EmailAuthProvider,
  reauthenticateWithCredential,
  updatePassword,
  updateProfile,
  sendPasswordResetEmail
} from "https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js";
import {
  getFirestore,
  doc,
  getDoc,
  setDoc,
  deleteDoc,
  collection,
  query,
  where,
  limit,
  getDocs
} from "https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyCFBP2d4WrhRSODgU5cLvSvOI9NVJXv-GQ",
  authDomain: "saudar-640d5.firebaseapp.com",
  projectId: "saudar-640d5",
  storageBucket: "saudar-640d5.firebasestorage.app",
  messagingSenderId: "143462619088",
  appId: "1:143462619088:web:eded5d361bf04dbb35cbd5"
};

const firebaseApp = initializeApp(firebaseConfig);
const auth = getAuth(firebaseApp);
const db = getFirestore(firebaseApp);

let currentUser = null;
let userUsername = '';
let userIsPublic = false;
let userBio = '';
let userTop3 = ['', '', ''];
let userAvatarDataUrl = '';
let isRegisterMode = false;

// When viewing another user's public profile, viewingProfile holds their snapshot object
let viewingProfile = null;

// Toast Notification Helper
const toastBanner = document.getElementById('toast-banner');
let toastTimer = null;

function showToast(message) {
  if (!toastBanner) return;
  clearTimeout(toastTimer);
  toastBanner.textContent = message;
  toastBanner.classList.remove('hidden');
  toastTimer = setTimeout(() => {
    toastBanner.classList.add('hidden');
  }, 2400);
}

// Username Normalization, Deterministic Fallback & Uniqueness
function sanitizeUsername(raw) {
  return (raw || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9._]/g, '')
    .slice(0, 24);
}

function deriveBaseUsernameFromEmail(email) {
  const localPart = (email || '').split('@')[0] || 'viaggiatore';
  const cleaned = sanitizeUsername(localPart);
  return cleaned.length >= 2 ? cleaned : `viaggiatore${cleaned}`;
}

async function isUsernameAvailable(candidate, ownerUid = null) {
  if (!candidate || candidate.length < 2) return false;
  const snap = await getDoc(doc(db, 'usernames', candidate));
  if (!snap.exists()) return true;
  if (ownerUid && snap.data()?.uid === ownerUid) return true;
  return false;
}

async function reserveUniqueUsername(preferredRaw, uid, email) {
  const base = sanitizeUsername(preferredRaw) || deriveBaseUsernameFromEmail(email);
  const root = base.length >= 2 ? base : 'viaggiatore';

  if (await isUsernameAvailable(root, uid)) {
    await setDoc(doc(db, 'usernames', root), {
      uid,
      username: root,
      updatedAt: new Date().toISOString()
    });
    return root;
  }

  let hash = 0;
  const seed = `${email || ''}|${uid || ''}`;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) % 9000;
  }
  const startNum = 1000 + hash;

  for (let offset = 0; offset < 50; offset++) {
    const candidate = `${root.slice(0, 18)}${startNum + offset}`;
    if (await isUsernameAvailable(candidate, uid)) {
      await setDoc(doc(db, 'usernames', candidate), {
        uid,
        username: candidate,
        updatedAt: new Date().toISOString()
      });
      return candidate;
    }
  }

  const fallback = `${root.slice(0, 14)}${Date.now().toString().slice(-4)}`;
  await setDoc(doc(db, 'usernames', fallback), {
    uid,
    username: fallback,
    updatedAt: new Date().toISOString()
  });
  return fallback;
}

// Auth UI
const authScreen = document.getElementById('auth-screen');
const authForm = document.getElementById('auth-form');
const authUsernameField = document.getElementById('auth-username-field');
const authUsername = document.getElementById('auth-username');
const authEmail = document.getElementById('auth-email');
const authPassword = document.getElementById('auth-password');
const authSubtitle = document.getElementById('auth-subtitle');
const authSubmitBtn = document.getElementById('auth-submit-btn');
const authSwitchText = document.getElementById('auth-switch-text');
const authSwitchBtn = document.getElementById('auth-switch-btn');
const authError = document.getElementById('auth-error');

function formatAuthError(code) {
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Email o password non corretti.';
    case 'auth/email-already-in-use':
      return 'Questa email è già registrata. Prova ad accedere.';
    case 'auth/weak-password':
      return 'La password deve avere almeno 6 caratteri.';
    case 'auth/invalid-email':
      return 'Inserisci un indirizzo email valido.';
    default:
      return 'Errore di accesso. Riprova tra poco.';
  }
}

authSwitchBtn.addEventListener('click', () => {
  isRegisterMode = !isRegisterMode;
  authError.classList.add('hidden');
  if (isRegisterMode) {
    authSubtitle.textContent = 'Crea un nuovo account personale';
    authUsernameField.classList.remove('hidden');
    authUsername.required = true;
    authSubmitBtn.textContent = 'Crea account';
    authSwitchText.textContent = 'Hai già un account?';
    authSwitchBtn.textContent = 'Accedi';
    authPassword.setAttribute('autocomplete', 'new-password');
  } else {
    authSubtitle.textContent = 'Accedi al tuo profilo di viaggio';
    authUsernameField.classList.add('hidden');
    authUsername.required = false;
    authSubmitBtn.textContent = 'Accedi';
    authSwitchText.textContent = 'Non hai ancora un account?';
    authSwitchBtn.textContent = 'Registrati';
    authPassword.setAttribute('autocomplete', 'current-password');
  }
});

authForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  authError.classList.add('hidden');
  authSubmitBtn.disabled = true;

  const rawUsername = authUsername.value.trim();
  const cleanUsername = sanitizeUsername(rawUsername);
  const email = authEmail.value.trim();
  const password = authPassword.value;

  if (isRegisterMode) {
    if (cleanUsername.length < 2) {
      authError.textContent = 'Inserisci un nome utente valido (almeno 2 caratteri).';
      authError.classList.remove('hidden');
      authSubmitBtn.disabled = false;
      return;
    }
    const available = await isUsernameAvailable(cleanUsername);
    if (!available) {
      authError.textContent = 'Questo nome utente è già in uso. Scegline un altro.';
      authError.classList.remove('hidden');
      authSubmitBtn.disabled = false;
      return;
    }
  }

  try {
    if (isRegisterMode) {
      const cred = await createUserWithEmailAndPassword(auth, email, password);
      const finalUsername = await reserveUniqueUsername(cleanUsername, cred.user.uid, email);
      userUsername = finalUsername;
      userIsPublic = false;
      userBio = '';
      userTop3 = ['', '', ''];
      await updateProfile(cred.user, { displayName: finalUsername });
      await setDoc(doc(db, 'users', cred.user.uid), {
        uid: cred.user.uid,
        username: finalUsername,
        usernameLower: finalUsername.toLowerCase(),
        isPublic: false,
        bio: '',
        top3: ['', '', ''],
        places: [],
        avatarDataUrl: '',
        updatedAt: new Date().toISOString()
      }, { merge: true });
    } else {
      await signInWithEmailAndPassword(auth, email, password);
    }
    authForm.reset();
  } catch (err) {
    authError.textContent = formatAuthError(err.code);
    authError.classList.remove('hidden');
  } finally {
    authSubmitBtn.disabled = false;
  }
});

// Menus & Logout
const desktopMenuToggleBtn = document.getElementById('btn-desktop-menu-toggle');
const desktopMenuDropdown = document.getElementById('desktop-menu-dropdown');

function closeDesktopMenu() {
  if (!desktopMenuDropdown) return;
  desktopMenuDropdown.classList.add('hidden');
  if (desktopMenuToggleBtn) {
    desktopMenuToggleBtn.setAttribute('aria-expanded', 'false');
  }
}

if (desktopMenuToggleBtn && desktopMenuDropdown) {
  desktopMenuToggleBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    const willOpen = desktopMenuDropdown.classList.contains('hidden');
    if (willOpen) {
      desktopMenuDropdown.classList.remove('hidden');
      desktopMenuToggleBtn.setAttribute('aria-expanded', 'true');
    } else {
      closeDesktopMenu();
    }
  });

  document.addEventListener('click', (e) => {
    if (!desktopMenuDropdown.contains(e.target) && !desktopMenuToggleBtn.contains(e.target)) {
      closeDesktopMenu();
    }
  });
}

async function handleLogout() {
  closeDesktopMenu();
  closeMobileDrawer();
  closeAccountModal();
  closeDetailPage();
  viewingProfile = null;
  await signOut(auth);
}

document.getElementById('btn-logout-desktop').addEventListener('click', handleLogout);
document.getElementById('btn-logout-mobile').addEventListener('click', handleLogout);

// Account Modal, Privacy Switch, Bulk Visibility & Interactive Avatar Cropper
const accountModal = document.getElementById('account-modal');
const accountPublicToggle = document.getElementById('account-public-toggle');
const accountPrivacyStatus = document.getElementById('account-privacy-status');
const accountUsernameForm = document.getElementById('account-username-form');
const accountUsernameInput = document.getElementById('account-username-input');
const mobileDrawerUsername = document.getElementById('mobile-drawer-username');
const accountEmailValue = document.getElementById('account-email-value');
const changePasswordForm = document.getElementById('change-password-form');
const currentPasswordInput = document.getElementById('current-password-input');
const newPasswordInput = document.getElementById('new-password-input');
const confirmPasswordInput = document.getElementById('confirm-password-input');
const accountFeedback = document.getElementById('account-feedback');
const btnSavePassword = document.getElementById('btn-save-password');
const btnSendResetEmail = document.getElementById('btn-send-reset-email');

const desktopAvatarBtn = document.getElementById('desktop-avatar-btn');
const mobileAvatarBtn = document.getElementById('mobile-avatar-btn');
const accountAvatarPreview = document.getElementById('account-avatar-preview');
const avatarFileInput = document.getElementById('avatar-file-input');
const btnRemoveAvatar = document.getElementById('btn-remove-avatar');

const btnBulkNotesPublic = document.getElementById('btn-bulk-notes-public');
const btnBulkNotesPrivate = document.getElementById('btn-bulk-notes-private');
const btnBulkDatesPublic = document.getElementById('btn-bulk-dates-public');
const btnBulkDatesPrivate = document.getElementById('btn-bulk-dates-private');
const btnBulkPhotosPublic = document.getElementById('btn-bulk-photos-public');
const btnBulkPhotosPrivate = document.getElementById('btn-bulk-photos-private');

async function setBulkFieldVisibility(fieldKey, makePublic) {
  if (!currentUser) return;
  places = places.map(p => ({ ...p, [fieldKey]: makePublic }));
  await syncUserCloudData();

  const labelMap = {
    notesPublic: 'Note',
    datePublic: 'Quando',
    photosPublic: 'Foto'
  };
  const label = labelMap[fieldKey] || 'Contenuti';
  const stateLabel = makePublic ? 'pubblici' : 'privati';
  setAccountFeedback(`${label} impostate come ${stateLabel} su tutti i luoghi.`, false);
  showToast(`${label} ${stateLabel} su tutti i luoghi`);
}

if (btnBulkNotesPublic) btnBulkNotesPublic.addEventListener('click', () => setBulkFieldVisibility('notesPublic', true));
if (btnBulkNotesPrivate) btnBulkNotesPrivate.addEventListener('click', () => setBulkFieldVisibility('notesPublic', false));
if (btnBulkDatesPublic) btnBulkDatesPublic.addEventListener('click', () => setBulkFieldVisibility('datePublic', true));
if (btnBulkDatesPrivate) btnBulkDatesPrivate.addEventListener('click', () => setBulkFieldVisibility('datePublic', false));
if (btnBulkPhotosPublic) btnBulkPhotosPublic.addEventListener('click', () => setBulkFieldVisibility('photosPublic', true));
if (btnBulkPhotosPrivate) btnBulkPhotosPrivate.addEventListener('click', () => setBulkFieldVisibility('photosPublic', false));

function getAvatarInitial(nameStr = '', emailStr = '') {
  if (nameStr) return nameStr.charAt(0).toUpperCase();
  if (emailStr) return emailStr.charAt(0).toUpperCase();
  return 'S';
}

function renderProfileAvatars() {
  const hasPhoto = Boolean(userAvatarDataUrl && userAvatarDataUrl.startsWith('data:image/'));
  const initial = getAvatarInitial(userUsername, currentUser?.email || '');

  [desktopAvatarBtn, mobileAvatarBtn, accountAvatarPreview].forEach(el => {
    if (!el) return;
    if (hasPhoto) {
      el.innerHTML = `<img src="${userAvatarDataUrl}" alt="Foto profilo" />`;
    } else {
      el.textContent = initial;
    }
  });

  if (mobileDrawerUsername) {
    mobileDrawerUsername.textContent = userUsername ? `@${userUsername}` : (currentUser?.email || '');
  }

  if (btnRemoveAvatar) {
    btnRemoveAvatar.classList.toggle('hidden', !hasPhoto);
  }
}

// Interactive Cropper State
const cropModal = document.getElementById('crop-modal');
const cropCanvas = document.getElementById('crop-canvas');
const cropZoomSlider = document.getElementById('crop-zoom-slider');
const btnConfirmCrop = document.getElementById('btn-confirm-crop');
const btnCancelCrop = document.getElementById('btn-cancel-crop');
const btnCloseCrop = document.getElementById('btn-close-crop');

let cropImg = null;
let cropZoom = 1;
let cropOffsetX = 0;
let cropOffsetY = 0;
let isCropDragging = false;
let cropDragStartX = 0;
let cropDragStartY = 0;

function drawCropCanvas() {
  if (!cropCanvas || !cropImg) return;
  const ctx = cropCanvas.getContext('2d');
  const size = cropCanvas.width;
  ctx.clearRect(0, 0, size, size);

  const baseScale = Math.max(size / cropImg.width, size / cropImg.height);
  const scale = baseScale * cropZoom;
  const drawW = cropImg.width * scale;
  const drawH = cropImg.height * scale;

  const maxOffsetX = Math.max(0, (drawW - size) / 2);
  const maxOffsetY = Math.max(0, (drawH - size) / 2);
  cropOffsetX = Math.max(-maxOffsetX, Math.min(maxOffsetX, cropOffsetX));
  cropOffsetY = Math.max(-maxOffsetY, Math.min(maxOffsetY, cropOffsetY));

  const dx = (size - drawW) / 2 + cropOffsetX;
  const dy = (size - drawH) / 2 + cropOffsetY;

  ctx.drawImage(cropImg, dx, dy, drawW, drawH);

  ctx.save();
  ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
  ctx.beginPath();
  ctx.rect(0, 0, size, size);
  ctx.arc(size / 2, size / 2, size / 2 - 4, 0, Math.PI * 2, true);
  ctx.fill();

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, size / 2 - 4, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function openCropModal(file) {
  const reader = new FileReader();
  reader.onload = (ev) => {
    const img = new Image();
    img.onload = () => {
      cropImg = img;
      cropZoom = 1;
      cropOffsetX = 0;
      cropOffsetY = 0;
      cropZoomSlider.value = '1';
      cropModal.classList.remove('hidden');
      drawCropCanvas();
    };
    img.src = ev.target.result;
  };
  reader.readAsDataURL(file);
}

function closeCropModal() {
  cropModal.classList.add('hidden');
  cropImg = null;
}

if (cropZoomSlider) {
  cropZoomSlider.addEventListener('input', () => {
    cropZoom = parseFloat(cropZoomSlider.value) || 1;
    drawCropCanvas();
  });
}

if (cropCanvas) {
  cropCanvas.addEventListener('pointerdown', (e) => {
    isCropDragging = true;
    cropDragStartX = e.clientX - cropOffsetX;
    cropDragStartY = e.clientY - cropOffsetY;
    cropCanvas.setPointerCapture(e.pointerId);
  });

  cropCanvas.addEventListener('pointermove', (e) => {
    if (!isCropDragging) return;
    cropOffsetX = e.clientX - cropDragStartX;
    cropOffsetY = e.clientY - cropDragStartY;
    drawCropCanvas();
  });

  const endCropDrag = (e) => {
    if (!isCropDragging) return;
    isCropDragging = false;
    if (e && cropCanvas.hasPointerCapture(e.pointerId)) {
      cropCanvas.releasePointerCapture(e.pointerId);
    }
  };
  cropCanvas.addEventListener('pointerup', endCropDrag);
  cropCanvas.addEventListener('pointercancel', endCropDrag);
}

if (btnCancelCrop) btnCancelCrop.addEventListener('click', closeCropModal);
if (btnCloseCrop) btnCloseCrop.addEventListener('click', closeCropModal);

if (btnConfirmCrop) {
  btnConfirmCrop.addEventListener('click', async () => {
    if (!cropImg) return;
    const outSize = 260;
    const outCanvas = document.createElement('canvas');
    outCanvas.width = outSize;
    outCanvas.height = outSize;
    const ctx = outCanvas.getContext('2d');

    const baseScale = Math.max(outSize / cropImg.width, outSize / cropImg.height);
    const scale = baseScale * cropZoom;
    const drawW = cropImg.width * scale;
    const drawH = cropImg.height * scale;
    const dx = (outSize - drawW) / 2 + cropOffsetX;
    const dy = (outSize - drawH) / 2 + cropOffsetY;

    ctx.drawImage(cropImg, dx, dy, drawW, drawH);
    userAvatarDataUrl = outCanvas.toDataURL('image/jpeg', 0.86);
    closeCropModal();
    renderProfileAvatars();
    renderProfilePage();
    await syncUserCloudData();
    showToast('Foto profilo aggiornata');
  });
}

if (avatarFileInput) {
  avatarFileInput.addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    openCropModal(file);
  });
}

if (btnRemoveAvatar) {
  btnRemoveAvatar.addEventListener('click', async () => {
    accountFeedback.classList.add('hidden');
    userAvatarDataUrl = '';
    renderProfileAvatars();
    renderProfilePage();
    await syncUserCloudData();
    setAccountFeedback('Immagine profilo rimossa.', false);
  });
}

// Account Privacy Toggle (Default Private)
if (accountPublicToggle) {
  accountPublicToggle.addEventListener('change', async () => {
    userIsPublic = accountPublicToggle.checked;
    accountPrivacyStatus.textContent = userIsPublic ? 'Profilo Pubblico' : 'Profilo Privato';
    renderProfilePage();
    await syncUserCloudData();
    showToast(userIsPublic ? 'Profilo impostato su Pubblico' : 'Profilo impostato su Privato');
  });
}

// Account Username Update (Mandatory & Unique)
if (accountUsernameForm) {
  accountUsernameForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    accountFeedback.classList.add('hidden');
    if (!currentUser) return;

    const rawNext = accountUsernameInput.value.trim();
    if (!rawNext) {
      accountUsernameInput.value = userUsername;
      setAccountFeedback('Il nome utente non può essere eliminato.', true);
      return;
    }

    const cleanNext = sanitizeUsername(rawNext);
    if (cleanNext.length < 2) {
      setAccountFeedback('Usa almeno 2 caratteri (lettere, numeri, punto o trattino basso).', true);
      return;
    }

    if (cleanNext === userUsername) {
      accountUsernameInput.value = userUsername;
      setAccountFeedback('Questo è già il tuo nome utente.', false);
      return;
    }

    const available = await isUsernameAvailable(cleanNext, currentUser.uid);
    if (!available) {
      setAccountFeedback('Questo nome utente è già occupato da un altro utente.', true);
      return;
    }

    try {
      const oldUsername = userUsername;
      await setDoc(doc(db, 'usernames', cleanNext), {
        uid: currentUser.uid,
        username: cleanNext,
        updatedAt: new Date().toISOString()
      });
      if (oldUsername && oldUsername !== cleanNext) {
        await deleteDoc(doc(db, 'usernames', oldUsername)).catch(() => {});
      }

      userUsername = cleanNext;
      accountUsernameInput.value = cleanNext;
      await updateProfile(currentUser, { displayName: cleanNext });
      renderProfileAvatars();
      renderProfilePage();
      await syncUserCloudData();
      setAccountFeedback('Nome utente aggiornato con successo.', false);
    } catch {
      setAccountFeedback('Impossibile aggiornare il nome utente.', true);
    }
  });
}

function setAccountFeedback(message, isError = false) {
  accountFeedback.textContent = message;
  accountFeedback.classList.remove('hidden', 'is-error', 'is-success');
  accountFeedback.classList.add(isError ? 'is-error' : 'is-success');
}

function openAccountModal() {
  closeDesktopMenu();
  closeMobileDrawer();
  if (!currentUser) return;
  if (accountUsernameInput) {
    accountUsernameInput.value = userUsername || '';
  }
  if (accountPublicToggle) {
    accountPublicToggle.checked = Boolean(userIsPublic);
    accountPrivacyStatus.textContent = userIsPublic ? 'Profilo Pubblico' : 'Profilo Privato';
  }
  accountEmailValue.textContent = currentUser.email || 'Email non disponibile';
  renderProfileAvatars();
  accountFeedback.classList.add('hidden');
  changePasswordForm.reset();
  accountModal.classList.remove('hidden');
}

function closeAccountModal() {
  accountModal.classList.add('hidden');
  accountFeedback.classList.add('hidden');
  changePasswordForm.reset();
}

if (desktopAvatarBtn) {
  desktopAvatarBtn.addEventListener('click', () => {
    viewingProfile = null;
    switchView('profile');
  });
}
if (mobileAvatarBtn) {
  mobileAvatarBtn.addEventListener('click', () => {
    closeMobileDrawer();
    viewingProfile = null;
    switchView('profile');
  });
}
document.getElementById('btn-account-desktop').addEventListener('click', openAccountModal);
document.getElementById('btn-account-mobile').addEventListener('click', openAccountModal);
document.getElementById('btn-profile-open-account').addEventListener('click', openAccountModal);
document.getElementById('btn-close-account').addEventListener('click', closeAccountModal);

accountModal.addEventListener('click', (e) => {
  if (e.target === accountModal) {
    closeAccountModal();
  }
});

changePasswordForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  accountFeedback.classList.add('hidden');

  if (!currentUser || !currentUser.email) {
    setAccountFeedback('Utente non autenticato.', true);
    return;
  }

  const currentPass = currentPasswordInput.value;
  const newPass = newPasswordInput.value;
  const confirmPass = confirmPasswordInput.value;

  if (newPass.length < 6) {
    setAccountFeedback('La nuova password deve avere almeno 6 caratteri.', true);
    return;
  }

  if (newPass !== confirmPass) {
    setAccountFeedback('La nuova password e la conferma non coincidono.', true);
    return;
  }

  btnSavePassword.disabled = true;
  try {
    const credential = EmailAuthProvider.credential(currentUser.email, currentPass);
    await reauthenticateWithCredential(currentUser, credential);
    await updatePassword(currentUser, newPass);
    changePasswordForm.reset();
    setAccountFeedback('Password aggiornata con successo.', false);
  } catch (err) {
    if (err.code === 'auth/invalid-credential' || err.code === 'auth/wrong-password') {
      setAccountFeedback('La password attuale non è corretta.', true);
    } else if (err.code === 'auth/weak-password') {
      setAccountFeedback('La nuova password è troppo debole (minimo 6 caratteri).', true);
    } else if (err.code === 'auth/too-many-requests') {
      setAccountFeedback('Troppi tentativi. Riprova tra qualche minuto.', true);
    } else {
      setAccountFeedback('Impossibile aggiornare la password in questo momento.', true);
    }
  } finally {
    btnSavePassword.disabled = false;
  }
});

btnSendResetEmail.addEventListener('click', async () => {
  accountFeedback.classList.add('hidden');
  if (!currentUser || !currentUser.email) {
    setAccountFeedback('Email utente non disponibile.', true);
    return;
  }

  btnSendResetEmail.disabled = true;
  try {
    await sendPasswordResetEmail(auth, currentUser.email);
    setAccountFeedback(`Email di reimpostazione inviata a ${currentUser.email}.`, false);
  } catch {
    setAccountFeedback('Errore nell\'invio dell\'email di reset. Riprova tra poco.', true);
  } finally {
    btnSendResetEmail.disabled = false;
  }
});

// Lightbox for Enlarged Profile / Place Photos
const photoLightbox = document.getElementById('photo-lightbox');
const lightboxImg = document.getElementById('lightbox-img');
const btnCloseLightbox = document.getElementById('btn-close-lightbox');

function openLightbox(src) {
  if (!src) return;
  lightboxImg.src = src;
  photoLightbox.classList.remove('hidden');
}

function closeLightbox() {
  photoLightbox.classList.add('hidden');
  lightboxImg.src = '';
}

if (btnCloseLightbox) btnCloseLightbox.addEventListener('click', closeLightbox);
if (photoLightbox) {
  photoLightbox.addEventListener('click', (e) => {
    if (e.target === photoLightbox) closeLightbox();
  });
}

// Mobile Drawer
const mobileDrawer = document.getElementById('mobile-drawer');
const btnMenuToggle = document.getElementById('btn-menu-toggle');
const btnExploreDrawerToggle = document.getElementById('btn-explore-drawer-toggle');

function closeMobileDrawer() {
  if (!mobileDrawer) return;
  mobileDrawer.classList.add('hidden');
  if (btnMenuToggle) {
    btnMenuToggle.setAttribute('aria-expanded', 'false');
  }
  if (btnExploreDrawerToggle) {
    btnExploreDrawerToggle.setAttribute('aria-expanded', 'false');
  }
}

function toggleMobileDrawer(sourceBtn = null) {
  if (!mobileDrawer) return;
  const willOpen = mobileDrawer.classList.contains('hidden');
  if (willOpen) {
    mobileDrawer.classList.remove('hidden');
    if (sourceBtn) sourceBtn.setAttribute('aria-expanded', 'true');
    if (btnMenuToggle) btnMenuToggle.setAttribute('aria-expanded', 'true');
  } else {
    closeMobileDrawer();
  }
}

if (btnMenuToggle) {
  btnMenuToggle.addEventListener('click', () => toggleMobileDrawer(btnMenuToggle));
}
if (btnExploreDrawerToggle) {
  btnExploreDrawerToggle.addEventListener('click', () => toggleMobileDrawer(btnExploreDrawerToggle));
}
mobileDrawer.addEventListener('click', (e) => {
  if (e.target === mobileDrawer) closeMobileDrawer();
});

// Mobile List Collapse
let isMobileListExpanded = false;
const listToggleBtn = document.getElementById('list-toggle-btn');
const listCollapsibleBody = document.getElementById('list-collapsible-body');
const listDropdownChevron = document.getElementById('list-dropdown-chevron');

function applyMobileListCollapseState() {
  const isMobile = window.innerWidth <= 768;
  if (!isMobile) {
    listCollapsibleBody.classList.remove('is-collapsed');
    listToggleBtn.setAttribute('aria-expanded', 'true');
    return;
  }

  if (isMobileListExpanded) {
    listCollapsibleBody.classList.remove('is-collapsed');
    listDropdownChevron.classList.add('is-open');
    listToggleBtn.setAttribute('aria-expanded', 'true');
  } else {
    listCollapsibleBody.classList.add('is-collapsed');
    listDropdownChevron.classList.remove('is-open');
    listToggleBtn.setAttribute('aria-expanded', 'false');
  }
}

listToggleBtn.addEventListener('click', () => {
  if (window.innerWidth > 768) return;
  isMobileListExpanded = !isMobileListExpanded;
  applyMobileListCollapseState();
});

// Desktop Sidebar Resizer & Collapse
const sidebarEl = document.getElementById('sidebar');
const sidebarResizerEl = document.getElementById('sidebar-resizer');
const btnSidebarCollapseEl = document.getElementById('btn-sidebar-collapse');
const btnCompactSearchEl = document.getElementById('btn-compact-search');
const desktopSearchInputEl = document.getElementById('search-input');

const SIDEBAR_MIN_W = 58;
const SIDEBAR_BADGE_FADE_THRESHOLD = 225;
const SIDEBAR_COMPACT_THRESHOLD = 95;
const SIDEBAR_DEFAULT_W = 310;
const SIDEBAR_MAX_W = 520;
let lastExpandedSidebarW = SIDEBAR_DEFAULT_W;

function setSidebarWidth(widthPx) {
  if (!sidebarEl) return;
  const clamped = Math.max(SIDEBAR_MIN_W, Math.min(SIDEBAR_MAX_W, widthPx));
  const hideBadges = clamped <= SIDEBAR_BADGE_FADE_THRESHOLD;
  const compact = clamped <= SIDEBAR_COMPACT_THRESHOLD;

  sidebarEl.style.width = `${clamped}px`;
  if (sidebarResizerEl) {
    sidebarResizerEl.style.left = `${Math.max(0, clamped - 3)}px`;
  }
  sidebarEl.classList.toggle('is-hiding-badges', hideBadges);
  sidebarEl.classList.toggle('is-compact', compact);

  if (btnSidebarCollapseEl) {
    btnSidebarCollapseEl.setAttribute('aria-pressed', String(compact));
    btnSidebarCollapseEl.textContent = compact ? '⇥' : '⇤';
    btnSidebarCollapseEl.title = compact
      ? 'Espandi barra laterale'
      : 'Comprimi barra solo bandiere';
  }

  map.invalidateSize({ animate: false });
  setTimeout(() => map.invalidateSize({ animate: false }), 290);
}

if (btnSidebarCollapseEl && sidebarEl) {
  btnSidebarCollapseEl.addEventListener('click', () => {
    const isCurrentlyCompact = sidebarEl.classList.contains('is-compact');
    if (isCurrentlyCompact) {
      setSidebarWidth(lastExpandedSidebarW > SIDEBAR_COMPACT_THRESHOLD ? lastExpandedSidebarW : SIDEBAR_DEFAULT_W);
    } else {
      const currentW = sidebarEl.getBoundingClientRect().width;
      if (currentW > SIDEBAR_COMPACT_THRESHOLD) {
        lastExpandedSidebarW = Math.round(currentW);
      }
      setSidebarWidth(SIDEBAR_MIN_W);
    }
  });
}

if (btnCompactSearchEl && sidebarEl) {
  btnCompactSearchEl.addEventListener('click', () => {
    setSidebarWidth(lastExpandedSidebarW > SIDEBAR_COMPACT_THRESHOLD ? lastExpandedSidebarW : SIDEBAR_DEFAULT_W);
    setTimeout(() => {
      if (desktopSearchInputEl) desktopSearchInputEl.focus();
    }, 180);
  });
}

if (sidebarResizerEl && sidebarEl) {
  let isResizingSidebar = false;

  sidebarResizerEl.addEventListener('pointerdown', (e) => {
    if (window.innerWidth <= 768) return;
    isResizingSidebar = true;
    sidebarResizerEl.setPointerCapture(e.pointerId);
    sidebarResizerEl.classList.add('is-resizing', 'is-dragging');
    sidebarEl.classList.add('is-dragging');
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
    e.preventDefault();
  });

  sidebarResizerEl.addEventListener('pointermove', (e) => {
    if (!isResizingSidebar) return;
    const nextW = Math.round(e.clientX);
    if (nextW > SIDEBAR_COMPACT_THRESHOLD) {
      lastExpandedSidebarW = Math.min(SIDEBAR_MAX_W, Math.max(180, nextW));
    }
    setSidebarWidth(nextW);
  });

  function stopResizingSidebar(e) {
    if (!isResizingSidebar) return;
    isResizingSidebar = false;
    if (e && sidebarResizerEl.hasPointerCapture(e.pointerId)) {
      sidebarResizerEl.releasePointerCapture(e.pointerId);
    }
    sidebarResizerEl.classList.remove('is-resizing', 'is-dragging');
    sidebarEl.classList.remove('is-dragging');
    document.body.style.cursor = '';
    document.body.style.userSelect = '';
  }

  sidebarResizerEl.addEventListener('pointerup', stopResizingSidebar);
  sidebarResizerEl.addEventListener('pointercancel', stopResizingSidebar);
}

window.addEventListener('resize', () => {
  if (window.innerWidth > 768 && sidebarEl) {
    const currentW = parseFloat(sidebarEl.style.width) || SIDEBAR_DEFAULT_W;
    setSidebarWidth(currentW);
  }
  applyMobileListCollapseState();
  setTimeout(() => map.invalidateSize(), 60);
});

// Map Initialization
const map = L.map('map', {
  center: [20, 10],
  zoom: 2,
  minZoom: 1,
  maxZoom: 16,
  zoomControl: false,
  zoomSnap: 0.5,
  zoomDelta: 0.5,
  scrollWheelZoom: true,
  wheelDebounceTime: 40,
  wheelPxPerZoomLevel: 120,
  zoomAnimation: true,
  maxBounds: [[-90, -180], [90, 180]],
  maxBoundsViscosity: 1.0,
  worldCopyJump: false
});

L.control.zoom({ position: 'bottomright' }).addTo(map);

L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}', {
  attribution: 'Tiles &copy; Esri',
  maxZoom: 16,
  keepBuffer: 4
}).addTo(map);

let places = [];
let currentView = 'profile';
let selectedHighlightedState = null;
let selectedHighlightedPlaceId = null;
let pendingMapClickPlace = null;
let reverseLookupSeq = 0;
let expandedCountryGroups = new Set();
let countriesGeoJSON = null;
let geoLayer = null;
let markersLayer = L.layerGroup().addTo(map);
let microstateHighlightLayer = L.layerGroup().addTo(map);
let previewPinLayer = L.layerGroup().addTo(map);

const MIN_CITY_ZOOM = 6;
const TOTAL_COUNTRIES = 195;

function getActivePlaces() {
  return viewingProfile ? (viewingProfile.places || []) : places;
}

const STATE_NAME_TO_ISO = {
  'afghanistan': 'af', 'albania': 'al', 'algeria': 'dz', 'andorra': 'ad', 'angola': 'ao',
  'antigua e barbuda': 'ag', 'antigua and barbuda': 'ag', 'arabia saudita': 'sa', 'saudi arabia': 'sa',
  'argentina': 'ar', 'armenia': 'am', 'australia': 'au', 'austria': 'at', 'azerbaigian': 'az',
  'azerbaijan': 'az', 'bahamas': 'bs', 'bahrein': 'bh', 'bahrain': 'bh', 'bangladesh': 'bd',
  'barbados': 'bb', 'belgio': 'be', 'belgium': 'be', 'belize': 'bz', 'benin': 'bj', 'bhutan': 'bt',
  'bielorussia': 'by', 'belarus': 'by', 'birmania': 'mm', 'myanmar': 'mm', 'bolivia': 'bo',
  'bosnia ed erzegovina': 'ba', 'bosnia and herzegovina': 'ba', 'botswana': 'bw', 'brasile': 'br',
  'brazil': 'br', 'brunei': 'bn', 'bulgaria': 'bg', 'burkina faso': 'bf', 'burundi': 'bi',
  'cambogia': 'kh', 'cambodia': 'kh', 'camerun': 'cm', 'cameroon': 'cm', 'canada': 'ca',
  'capo verde': 'cv', 'cape verde': 'cv', 'ciad': 'td', 'chad': 'td', 'cile': 'cl', 'chile': 'cl',
  'cina': 'cn', 'china': 'cn', 'cipro': 'cy', 'cyprus': 'cy', 'città del vaticano': 'va',
  'stato della città del vaticano': 'va', 'vatican': 'va', 'vatican city': 'va', 'colombia': 'co',
  'comore': 'km', 'comoros': 'km', 'corea del nord': 'kp', 'north korea': 'kp',
  'corea del sud': 'kr', 'south korea': 'kr', 'costa d\'avorio': 'ci', 'ivory coast': 'ci',
  'costa rica': 'cr', 'croazia': 'hr', 'croatia': 'hr', 'cuba': 'cu', 'danimarca': 'dk',
  'denmark': 'dk', 'dominica': 'dm', 'ecuador': 'ec', 'egitto': 'eg', 'egypt': 'eg',
  'el salvador': 'sv', 'emirati arabi uniti': 'ae', 'united arab emirates': 'ae', 'eritrea': 'er',
  'estonia': 'ee', 'eswatini': 'sz', 'swaziland': 'sz', 'etiopia': 'et', 'ethiopia': 'et',
  'figi': 'fj', 'fiji': 'fj', 'filippine': 'ph', 'philippines': 'ph', 'finlandia': 'fi',
  'finland': 'fi', 'francia': 'fr', 'france': 'fr', 'gabon': 'ga', 'gambia': 'gm',
  'georgia': 'ge', 'germania': 'de', 'germany': 'de', 'ghana': 'gh', 'giamaica': 'jm',
  'jamaica': 'jm', 'giappone': 'jp', 'japan': 'jp', 'gibuti': 'dj', 'djibouti': 'dj',
  'giordania': 'jo', 'jordan': 'jo', 'grecia': 'gr', 'greece': 'gr', 'grenada': 'gd',
  'guatemala': 'gt', 'guinea': 'gn', 'guinea-bissau': 'gw', 'guinea equatoriale': 'gq',
  'equatorial guinea': 'gq', 'guyana': 'gy', 'haiti': 'ht', 'honduras': 'hn', 'india': 'in',
  'indonesia': 'id', 'iran': 'ir', 'iraq': 'iq', 'irlanda': 'ie', 'ireland': 'ie',
  'islanda': 'is', 'iceland': 'is', 'israele': 'il', 'israel': 'il', 'italia': 'it', 'italy': 'it',
  'kazakistan': 'kz', 'kazakhstan': 'kz', 'kenya': 'ke', 'kirghizistan': 'kg', 'kyrgyzstan': 'kg',
  'kiribati': 'ki', 'kuwait': 'kw', 'laos': 'la', 'lesotho': 'ls', 'lettonia': 'lv',
  'latvia': 'lv', 'libano': 'lb', 'lebanon': 'lb', 'liberia': 'lr', 'libia': 'ly', 'libya': 'ly',
  'liechtenstein': 'li', 'lituania': 'lt', 'lithuania': 'lt', 'lussemburgo': 'lu', 'luxembourg': 'lu',
  'macedonia del nord': 'mk', 'north macedonia': 'mk', 'madagascar': 'mg', 'malawi': 'mw',
  'malaysia': 'my', 'malesia': 'my', 'maldive': 'mv', 'maldives': 'mv', 'mali': 'ml', 'malta': 'mt',
  'marocco': 'ma', 'morocco': 'ma', 'mauritania': 'mr', 'mauritius': 'mu', 'messico': 'mx',
  'mexico': 'mx', 'micronesia': 'fm', 'moldavia': 'md', 'moldova': 'md', 'monaco': 'mc',
  'principato di monaco': 'mc', 'mongolia': 'mn', 'montenegro': 'me', 'mozambico': 'mz',
  'mozambique': 'mz', 'namibia': 'na', 'nauru': 'nr', 'nepal': 'np', 'nicaragua': 'ni',
  'niger': 'ne', 'nigeria': 'ng', 'norvegia': 'no', 'norway': 'no', 'nuova zelanda': 'nz',
  'new zealand': 'nz', 'oman': 'om', 'paesi bassi': 'nl', 'netherlands': 'nl', 'olanda': 'nl',
  'pakistan': 'pk', 'palau': 'pw', 'palestina': 'ps', 'palestine': 'ps', 'panama': 'pa',
  'papua nuova guinea': 'pg', 'papua new guinea': 'pg', 'paraguay': 'py', 'perù': 'pe',
  'peru': 'pe', 'polonia': 'pl', 'poland': 'pl', 'portogallo': 'pt', 'portugal': 'pt',
  'qatar': 'qa', 'regno unito': 'gb', 'united kingdom': 'gb', 'repubblica ceca': 'cz',
  'czechia': 'cz', 'czech republic': 'cz', 'repubblica centrafricana': 'cf',
  'central african republic': 'cf', 'repubblica del congo': 'cg', 'repubblica democratica del congo': 'cd',
  'repubblica dominicana': 'do', 'dominican republic': 'do', 'romania': 'ro', 'ruanda': 'rw',
  'rwanda': 'rw', 'russia': 'ru', 'saint kitts e nevis': 'kn', 'saint lucia': 'lc',
  'saint vincent e grenadine': 'vc', 'samoa': 'ws', 'san marino': 'sm', 'são tomé e príncipe': 'st',
  'senegal': 'sn', 'serbia': 'rs', 'seychelles': 'sc', 'sierra leone': 'sl', 'singapore': 'sg',
  'siria': 'sy', 'syria': 'sy', 'slovacchia': 'sk', 'slovakia': 'sk', 'slovenia': 'si',
  'somalia': 'so', 'spagna': 'es', 'spain': 'es', 'sri lanka': 'lk', 'stati uniti': 'us',
  'stati uniti d\'america': 'us', 'united states': 'us', 'united states of america': 'us',
  'sudafrica': 'za', 'south africa': 'za', 'sudan': 'sd', 'sudan del sud': 'ss',
  'south sudan': 'ss', 'suriname': 'sr', 'svezia': 'se', 'sweden': 'se', 'svizzera': 'ch',
  'switzerland': 'ch', 'tagikistan': 'tj', 'tajikistan': 'tj', 'taiwan': 'tw', 'tanzania': 'tz',
  'thailandia': 'th', 'thailand': 'th', 'timor est': 'tl', 'togo': 'tg', 'tonga': 'to',
  'trinidad e tobago': 'tt', 'tunisia': 'tn', 'turchia': 'tr', 'turkey': 'tr', 'türkiye': 'tr',
  'turkmenistan': 'tm', 'tuvalu': 'tv', 'ucraina': 'ua', 'ukraine': 'ua', 'uganda': 'ug',
  'ungheria': 'hu', 'hungary': 'hu', 'uruguay': 'uy', 'uzbekistan': 'uz', 'vanuatu': 'vu',
  'venezuela': 've', 'vietnam': 'vn', 'yemen': 'ye', 'zambia': 'zm', 'zimbabwe': 'zw'
};

function resolveIsoCode(countryName, fallbackCode = '') {
  const cleanCode = (fallbackCode || '').toLowerCase().trim();
  if (/^[a-z]{2}$/.test(cleanCode)) return cleanCode;

  const cleanName = (countryName || '').toLowerCase().trim();
  if (STATE_NAME_TO_ISO[cleanName]) return STATE_NAME_TO_ISO[cleanName];

  const sourceList = getActivePlaces();
  const matchingPlace = sourceList.find(p => {
    const pCountry = (p.countryName || '').toLowerCase().trim();
    const pName = (p.name || '').toLowerCase().trim();
    return (pCountry === cleanName || pName === cleanName) && /^[a-z]{2}$/i.test(p.countryCode || '');
  });
  if (matchingPlace) return matchingPlace.countryCode.toLowerCase().trim();

  return '';
}

function getFlagImgHtml(countryName, fallbackCode = '') {
  const iso = resolveIsoCode(countryName, fallbackCode);
  if (!iso) return '';
  return `<img class="country-flag" src="https://flagcdn.com/w40/${iso}.png" alt="" loading="lazy" onerror="this.style.display='none'" />`;
}

// Cloud Sync
async function syncUserCloudData() {
  if (!currentUser) return;
  try {
    const userDocRef = doc(db, 'users', currentUser.uid);
    await setDoc(userDocRef, {
      uid: currentUser.uid,
      username: userUsername,
      usernameLower: (userUsername || '').toLowerCase(),
      isPublic: Boolean(userIsPublic),
      bio: userBio || '',
      top3: Array.isArray(userTop3) ? userTop3 : ['', '', ''],
      places,
      avatarDataUrl: userAvatarDataUrl,
      updatedAt: new Date().toISOString()
    }, { merge: true });
  } catch (err) {
    console.error('Errore salvataggio cloud:', err);
  }
}

async function loadUserCloudData(uid) {
  const userDocRef = doc(db, 'users', uid);
  const snap = await getDoc(userDocRef);

  if (snap.exists()) {
    const data = snap.data();
    places = Array.isArray(data.places) ? data.places : [];
    userAvatarDataUrl = typeof data.avatarDataUrl === 'string' ? data.avatarDataUrl : '';
    userIsPublic = Boolean(data.isPublic);
    userBio = typeof data.bio === 'string' ? data.bio : '';
    userTop3 = Array.isArray(data.top3) && data.top3.length === 3 ? data.top3 : ['', '', ''];

    const existingUsername = sanitizeUsername(data.username || currentUser?.displayName || '');
    if (existingUsername.length >= 2) {
      userUsername = existingUsername;
      await setDoc(doc(db, 'usernames', userUsername), {
        uid,
        username: userUsername,
        updatedAt: new Date().toISOString()
      }, { merge: true });
    } else {
      userUsername = await reserveUniqueUsername('', uid, currentUser?.email || '');
      await updateProfile(currentUser, { displayName: userUsername });
      await syncUserCloudData();
    }
  } else {
    const legacyPlaces = JSON.parse(localStorage.getItem('silvia_travel_places')) || [];
    places = legacyPlaces;
    userAvatarDataUrl = '';
    userIsPublic = false;
    userBio = '';
    userTop3 = ['', '', ''];
    userUsername = await reserveUniqueUsername(currentUser?.displayName || '', uid, currentUser?.email || '');
    await updateProfile(currentUser, { displayName: userUsername });
    await syncUserCloudData();
  }

  renderProfileAvatars();
  renderApp();
}

onAuthStateChanged(auth, async (user) => {
  currentUser = user;
  viewingProfile = null;
  selectedHighlightedPlaceId = null;
  selectedHighlightedState = null;
  pendingMapClickPlace = null;
  expandedCountryGroups.clear();
  isMobileListExpanded = false;
  closeDesktopMenu();
  closeMobileDrawer();
  closeDetailPage();

  if (user) {
    userUsername = sanitizeUsername(user.displayName || '') || deriveBaseUsernameFromEmail(user.email || '');
    authScreen.classList.add('hidden');
    currentView = 'profile';
    syncNavButtonsState();
    renderProfileAvatars();
    applyMobileListCollapseState();
    await loadUserCloudData(user.uid);
  } else {
    closeAccountModal();
    places = [];
    userAvatarDataUrl = '';
    userUsername = '';
    userBio = '';
    userIsPublic = false;
    userTop3 = ['', '', ''];
    renderProfileAvatars();
    renderApp();
    authScreen.classList.remove('hidden');
  }
});

// Marker Icons
const VIEW_PALETTE = {
  cities: { main: '#e11d8a', text: '#db2777', groupClass: 'theme-cities' },
  countries: { main: '#f97316', text: '#ea580c', groupClass: 'theme-countries' },
  wishlist: { main: '#10b981', text: '#059669', groupClass: 'theme-wishlist' },
  explore: { main: '#18181b', text: '#18181b', groupClass: 'theme-cities' },
  profile: { main: '#18181b', text: '#18181b', groupClass: 'theme-cities' }
};

function makeCirclePin(bg, borderColor, size = 12, ringColor = '') {
  const shadow = ringColor
    ? `0 0 0 3px ${ringColor},0 2px 6px rgba(0,0,0,0.35)`
    : '0 1px 4px rgba(0,0,0,0.28)';
  return L.divIcon({
    className: 'custom-pin',
    html: `<div style="background:${bg};width:${size}px;height:${size}px;border-radius:50%;border:2.5px solid ${borderColor};box-shadow:${shadow};"></div>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2]
  });
}

const visitedIcon = makeCirclePin('#e11d8a', '#ffffff', 12);
const visitedStateIcon = makeCirclePin('#9d174d', '#ffffff', 12);
const selectedVisitedIcon = makeCirclePin('#be123c', '#ffffff', 18, 'rgba(225,29,138,0.35)');
const selectedVisitedStateIcon = makeCirclePin('#831843', '#ffffff', 18, 'rgba(157,23,77,0.38)');

const wishlistIcon = makeCirclePin('#10b981', '#ffffff', 12);
const wishlistStateIcon = makeCirclePin('#047857', '#ffffff', 12);
const selectedWishlistIcon = makeCirclePin('#059669', '#ffffff', 18, 'rgba(16,185,129,0.35)');
const selectedWishlistStateIcon = makeCirclePin('#064e3b', '#ffffff', 18, 'rgba(4,120,87,0.38)');

const friendVisitedIcon = makeCirclePin('#a1a1aa', '#e11d8a', 13);
const friendSelectedVisitedIcon = makeCirclePin('#71717a', '#e11d8a', 18, 'rgba(225,29,138,0.32)');
const friendWishlistIcon = makeCirclePin('#a1a1aa', '#10b981', 13);
const friendSelectedWishlistIcon = makeCirclePin('#71717a', '#10b981', 18, 'rgba(16,185,129,0.32)');

const previewCandidateIcon = L.divIcon({
  className: 'custom-pin',
  html: `
    <svg width="20" height="26" viewBox="0 0 20 26" fill="none" xmlns="http://www.w3.org/2000/svg" style="display:block;filter:drop-shadow(0 2px 4px rgba(0,0,0,0.3));">
      <path d="M10 1C5.03 1 1 5.03 1 10C1 16.5 10 25 10 25C10 25 19 16.5 19 10C19 5.03 14.97 1 10 1Z" fill="#18181b" stroke="#ffffff" stroke-width="1.8"/>
    </svg>
  `,
  iconSize: [20, 26],
  iconAnchor: [10, 25]
});

function getPlaceMarkerIcon(place, mode) {
  const isState = place.type === 'stato';
  const isSelected = place.id === selectedHighlightedPlaceId;

  if (viewingProfile) {
    if (mode === 'wishlist') {
      return isSelected ? friendSelectedWishlistIcon : friendWishlistIcon;
    }
    return isSelected ? friendSelectedVisitedIcon : friendVisitedIcon;
  }

  if (mode === 'wishlist') {
    if (isState) return isSelected ? selectedWishlistStateIcon : wishlistStateIcon;
    return isSelected ? selectedWishlistIcon : wishlistIcon;
  }

  if (isState) return isSelected ? selectedVisitedStateIcon : visitedStateIcon;
  return isSelected ? selectedVisitedIcon : visitedIcon;
}

// Country & Microstate Helpers
const microstatesMap = {
  'città del vaticano': 'vatican',
  'stato della città del vaticano': 'vatican',
  'vatican city': 'vatican',
  'vatican': 'vatican',
  'principato di monaco': 'monaco',
  'monaco': 'monaco',
  'san marino': 'san marino',
  'liechtenstein': 'liechtenstein',
  'andorra': 'andorra'
};

const microstateCoords = {
  'vatican': [41.9029, 12.4534],
  'monaco': [43.7384, 7.4246],
  'san marino': [43.9424, 12.4578],
  'liechtenstein': [47.1660, 9.5554],
  'andorra': [42.5063, 1.5218]
};

const itToEn = {
  'italia': 'italy', 'francia': 'france', 'spagna': 'spain', 'portogallo': 'portugal',
  'regno unito': 'united kingdom', 'germania': 'germany', 'svizzera': 'switzerland',
  'austria': 'austria', 'grecia': 'greece', 'stati uniti': 'united states of america',
  'paesi bassi': 'netherlands', 'belgio': 'belgium', 'irlanda': 'ireland',
  'croazia': 'croatia', 'giappone': 'japan'
};

function normalizeMicrostate(str) {
  const clean = (str || '').toLowerCase().trim();
  return microstatesMap[clean] || null;
}

function isTinyMicrostate(stateName) {
  return Boolean(normalizeMicrostate(stateName));
}

function canonicalStateKey(name) {
  const clean = (name || '').toLowerCase().trim();
  if (!clean) return '';
  const micro = normalizeMicrostate(clean);
  if (micro) return 'micro:' + micro;
  if (itToEn[clean]) return itToEn[clean];
  return clean;
}

function matchesSingleStateName(geoName, targetStateName) {
  const k1 = canonicalStateKey(geoName);
  const k2 = canonicalStateKey(targetStateName);
  return Boolean(k1 && k2 && k1 === k2);
}

function formatDisplayCountryName(rawName) {
  const clean = (rawName || '').trim();
  if (!clean) return '';
  return clean.charAt(0).toUpperCase() + clean.slice(1);
}

function getPlaceCountryLabel(place) {
  const cName = (place.countryName || '').trim();
  const pName = (place.name || '').trim();
  if (cName) return formatDisplayCountryName(cName);
  if (place.type === 'stato' && pName) return formatDisplayCountryName(pName);
  return 'Altro';
}

function getPlaceGroupStateId(place, viewKey) {
  const countryLabel = getPlaceCountryLabel(place);
  const groupKey = canonicalStateKey(countryLabel) || countryLabel.toLowerCase();
  return `${viewKey}:${groupKey}`;
}

function expandGroupForPlace(place) {
  if (!place) return;
  const viewKey = place.status === 'wishlist' ? 'wishlist' : 'cities';
  expandedCountryGroups.add(getPlaceGroupStateId(place, viewKey));
}

function isCityOrMicrostateEntry(place) {
  if (place.type === 'comune') return true;
  if (place.type === 'stato' && normalizeMicrostate(place.name)) return true;
  return false;
}

function getUniqueStatesMap(subsetPlaces) {
  const stateLabelsMap = new Map();

  subsetPlaces.forEach(p => {
    const cName = (p.countryName || '').trim();
    const pName = (p.name || '').trim();

    const microFromCountry = normalizeMicrostate(cName);
    const microFromPlace = p.type === 'stato' ? normalizeMicrostate(pName) : null;

    if (microFromCountry) {
      const key = 'micro:' + microFromCountry;
      if (!stateLabelsMap.has(key)) stateLabelsMap.set(key, formatDisplayCountryName(cName));
    } else if (microFromPlace) {
      const key = 'micro:' + microFromPlace;
      if (!stateLabelsMap.has(key)) stateLabelsMap.set(key, formatDisplayCountryName(pName));
    } else if (cName) {
      const key = canonicalStateKey(cName);
      if (!stateLabelsMap.has(key)) stateLabelsMap.set(key, formatDisplayCountryName(cName));
    } else if (p.type === 'stato' && pName) {
      const key = canonicalStateKey(pName);
      if (!stateLabelsMap.has(key)) stateLabelsMap.set(key, formatDisplayCountryName(pName));
    }
  });

  return stateLabelsMap;
}

function findExistingSavedMatch(item) {
  const addr = item.address || {};
  const candidateName = (
    item.name || addr.city || addr.town || addr.village || addr.country ||
    item.display_name.split(',')[0] || ''
  ).toLowerCase().trim();

  const candidateCode = (addr.country_code || '').toUpperCase().trim();
  const candidateCountryKey = canonicalStateKey(addr.country || '');
  const candidateLat = parseFloat(item.lat);
  const candidateLon = parseFloat(item.lon);

  return places.find(p => {
    const savedName = (p.name || '').toLowerCase().trim();
    const savedCode = (p.countryCode || '').toUpperCase().trim();
    const savedCountryKey = canonicalStateKey(p.countryName || '');

    const sameCountry =
      (candidateCode && savedCode && candidateCode === savedCode) ||
      (candidateCountryKey && savedCountryKey && candidateCountryKey === savedCountryKey);

    if (savedName && candidateName && savedName === candidateName && (sameCountry || (!savedCode && !savedCountryKey))) {
      return true;
    }

    if (!Number.isNaN(candidateLat) && !Number.isNaN(candidateLon) && !Number.isNaN(p.lat) && !Number.isNaN(p.lon)) {
      const closeCoords = Math.abs(p.lat - candidateLat) < 0.08 && Math.abs(p.lon - candidateLon) < 0.08;
      if (closeCoords && savedName === candidateName) return true;
    }

    return false;
  });
}

// GeoJSON Loader
function normalizeGeoJSONCollection(rawData) {
  if (!rawData || !Array.isArray(rawData.features)) return null;
  const normalizedFeatures = rawData.features
    .map(f => {
      const props = f.properties || {};
      const resolvedName =
        props.name || props.ADMIN || props.NAME || props.name_long || props.sovereignt || '';
      if (!resolvedName) return null;
      return { ...f, properties: { ...props, name: resolvedName } };
    })
    .filter(Boolean);

  return { type: 'FeatureCollection', features: normalizedFeatures };
}

const geoSources = [
  'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_admin_0_countries.geojson',
  'https://raw.githubusercontent.com/datasets/geo-countries/master/data/countries.geojson',
  'https://raw.githubusercontent.com/johan/world.geo.json/master/countries.geo.json'
];

function loadCountriesGeoJSON(index = 0) {
  if (index >= geoSources.length) {
    renderApp();
    return;
  }

  fetch(geoSources[index])
    .then(res => {
      if (!res.ok) throw new Error('Network error');
      return res.json();
    })
    .then(data => {
      const normalized = normalizeGeoJSONCollection(data);
      if (!normalized || normalized.features.length === 0) throw new Error('Empty GeoJSON');
      countriesGeoJSON = normalized;
      renderApp();
    })
    .catch(() => loadCountriesGeoJSON(index + 1));
}

loadCountriesGeoJSON();

// Reverse Geocoding on Map Click (Own Profile Only)
function extractPlaceFromZoom(data, currentZoom) {
  const addr = data.address || {};
  const countryName = addr.country || '';
  const countryCode = (addr.country_code || '').toUpperCase();
  const stateRegion = addr.state || addr.region || '';
  const provinceCounty = addr.province || addr.county || addr.state_district || '';
  const cityLevel = addr.city || addr.town || '';
  const smallTownLevel =
    addr.village || addr.municipality || addr.hamlet || addr.suburb ||
    addr.locality || addr.town || addr.city || '';

  let resolvedName = '';
  let resolvedType = 'comune';
  let levelLabel = 'Località';

  if (currentZoom <= 4) {
    resolvedName = countryName || data.name || (data.display_name || '').split(',')[0] || '';
    resolvedType = 'stato';
    levelLabel = 'Stato';
  } else if (currentZoom <= 6.5) {
    resolvedName = stateRegion || countryName || data.name || '';
    resolvedType = stateRegion ? 'comune' : 'stato';
    levelLabel = stateRegion ? 'Regione' : 'Stato';
  } else if (currentZoom <= 9.5) {
    resolvedName = cityLevel || provinceCounty || stateRegion || smallTownLevel || countryName || '';
    resolvedType = 'comune';
    levelLabel = cityLevel ? 'Città' : 'Provincia / Area';
  } else {
    resolvedName = smallTownLevel || cityLevel || provinceCounty || stateRegion || countryName || '';
    resolvedType = 'comune';
    levelLabel = 'Comune / Località';
  }

  if (normalizeMicrostate(resolvedName)) {
    resolvedType = 'stato';
    levelLabel = 'Stato';
  }

  return {
    name: resolvedName.trim(),
    countryName: countryName.trim(),
    countryCode,
    type: resolvedType,
    levelLabel
  };
}

function getNominatimZoomParam(z) {
  if (z <= 4) return 3;
  if (z <= 6.5) return 5;
  if (z <= 9.5) return 10;
  return 14;
}

map.on('click', async (e) => {
  if (viewingProfile) return;
  if (currentView !== 'cities' && currentView !== 'wishlist') return;

  const { lat, lng } = e.latlng;
  const wrappedLng = ((((lng + 180) % 360) + 360) % 360) - 180;
  const zoomNow = map.getZoom();
  const reqId = ++reverseLookupSeq;

  selectedHighlightedPlaceId = null;
  pendingMapClickPlace = {
    loading: true,
    lat,
    lon: wrappedLng,
    name: 'Ricerca luogo...',
    countryName: '',
    countryCode: '',
    type: 'comune',
    levelLabel: '',
    date: '',
    datePublic: false,
    notes: '',
    notesPublic: false,
    photos: [],
    photosPublic: false
  };
  renderApp();

  try {
    const nominatimZoom = getNominatimZoomParam(zoomNow);
    const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&addressdetails=1&accept-language=it&zoom=${nominatimZoom}&lat=${lat}&lon=${wrappedLng}`;
    const res = await fetch(url);
    if (!res.ok) throw new Error('Reverse geocoding error');
    const data = await res.json();

    if (reqId !== reverseLookupSeq) return;

    if (!data || data.error || !data.address) {
      pendingMapClickPlace = null;
      renderApp();
      return;
    }

    const extracted = extractPlaceFromZoom(data, zoomNow);
    if (!extracted.name) {
      pendingMapClickPlace = null;
      renderApp();
      return;
    }

    pendingMapClickPlace = {
      loading: false,
      lat,
      lon: wrappedLng,
      name: extracted.name,
      countryName: extracted.countryName,
      countryCode: extracted.countryCode,
      type: extracted.type,
      levelLabel: extracted.levelLabel,
      date: '',
      datePublic: false,
      notes: '',
      notesPublic: false,
      photos: [],
      photosPublic: false
    };
    renderApp();
  } catch {
    if (reqId !== reverseLookupSeq) return;
    pendingMapClickPlace = null;
    renderApp();
  }
});

// Place Photo Compression & Lock SVG Icons
function compressPlacePhoto(file, maxDim = 640) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        let w = img.width;
        let h = img.height;
        if (w > maxDim || h > maxDim) {
          if (w >= h) {
            h = Math.round((h * maxDim) / w);
            w = maxDim;
          } else {
            w = Math.round((w * maxDim) / h);
            h = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', 0.78));
      };
      img.onerror = reject;
      img.src = ev.target.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function getLockButtonHtml(isPublic) {
  if (isPublic) {
    return `
      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <rect x="4" y="11" width="16" height="10" rx="2"></rect>
        <path d="M8 11V7a4 4 0 0 1 7.6-1.7"></path>
      </svg>
      <span>Pubblico</span>
    `;
  }
  return `
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <rect x="4" y="11" width="16" height="10" rx="2"></rect>
      <path d="M8 11V7a4 4 0 0 1 8 0v4"></path>
    </svg>
    <span>Privato</span>
  `;
}

// Copy Friend's Place to Own List
async function copyFriendPlaceToOwn(friendPlace, targetStatus) {
  if (!friendPlace || !currentUser) return;

  const alreadyExists = places.some(p =>
    (p.name || '').toLowerCase().trim() === (friendPlace.name || '').toLowerCase().trim() &&
    canonicalStateKey(p.countryName) === canonicalStateKey(friendPlace.countryName) &&
    p.status === targetStatus
  );

  if (alreadyExists) {
    showToast(targetStatus === 'wishlist' ? 'Già nella tua Wishlist' : 'Già nei tuoi Visitati');
    return;
  }

  const copiedPlace = {
    id: Date.now().toString(),
    name: friendPlace.name,
    lat: friendPlace.lat,
    lon: friendPlace.lon,
    countryCode: friendPlace.countryCode || '',
    countryName: friendPlace.countryName || '',
    status: targetStatus,
    type: friendPlace.type || 'comune',
    date: '',
    datePublic: false,
    notes: '',
    notesPublic: false,
    photos: [],
    photosPublic: false
  };

  places.push(copiedPlace);
  await syncUserCloudData();
  showToast(
    targetStatus === 'wishlist'
      ? `${friendPlace.name} aggiunto alla tua Wishlist`
      : `${friendPlace.name} aggiunto ai tuoi Visitati`
  );
}

// Mobile Detail Page Overlay
const detailPageOverlay = document.getElementById('place-detail-page');
const detailPageTitle = document.getElementById('detail-page-title');
const detailPageSubtitle = document.getElementById('detail-page-subtitle');
const detailDateInput = document.getElementById('detail-date-input');
const detailDateLockBtn = document.getElementById('detail-date-lock-btn');
const detailNoteInput = document.getElementById('detail-note-input');
const detailNoteLockBtn = document.getElementById('detail-note-lock-btn');
const detailPhotosLockBtn = document.getElementById('detail-photos-lock-btn');
const detailPhotosGrid = document.getElementById('detail-photos-grid');
const detailPhotoUploadLabel = document.getElementById('detail-photo-upload-label');
const detailPhotoInput = document.getElementById('detail-photo-input');
const btnDetailSave = document.getElementById('btn-detail-save');
const detailOwnerActions = document.getElementById('detail-owner-actions');
const detailFriendActions = document.getElementById('detail-friend-actions');
const btnDetailCopyVisited = document.getElementById('btn-detail-copy-visited');
const btnDetailCopyWishlist = document.getElementById('btn-detail-copy-wishlist');

let detailDraftDatePublic = false;
let detailDraftNotesPublic = false;
let detailDraftPhotosPublic = false;
let detailDraftPhotos = [];

function renderDetailPhotosGrid(isReadOnly = false) {
  detailPhotosGrid.innerHTML = '';
  detailDraftPhotos.forEach((src, idx) => {
    const item = document.createElement('div');
    item.className = 'place-photo-thumb';
    const img = document.createElement('img');
    img.src = src;
    img.alt = 'Foto luogo';
    img.addEventListener('click', () => openLightbox(src));
    item.appendChild(img);

    if (!isReadOnly) {
      const rmBtn = document.createElement('button');
      rmBtn.type = 'button';
      rmBtn.className = 'place-photo-remove';
      rmBtn.textContent = 'x';
      rmBtn.addEventListener('click', () => {
        detailDraftPhotos.splice(idx, 1);
        renderDetailPhotosGrid(false);
      });
      item.appendChild(rmBtn);
    }

    detailPhotosGrid.appendChild(item);
  });
}

function syncDetailLockButtons(isReadOnly = false) {
  if (detailDateLockBtn) {
    detailDateLockBtn.classList.toggle('hidden', isReadOnly);
    detailDateLockBtn.className = `lock-toggle-btn ${detailDraftDatePublic ? 'is-public' : 'is-private'}`;
    detailDateLockBtn.innerHTML = getLockButtonHtml(detailDraftDatePublic);
  }

  detailNoteLockBtn.classList.toggle('hidden', isReadOnly);
  detailPhotosLockBtn.classList.toggle('hidden', isReadOnly);
  detailPhotoUploadLabel.classList.toggle('hidden', isReadOnly);

  detailNoteLockBtn.className = `lock-toggle-btn ${detailDraftNotesPublic ? 'is-public' : 'is-private'}`;
  detailNoteLockBtn.innerHTML = getLockButtonHtml(detailDraftNotesPublic);

  detailPhotosLockBtn.className = `lock-toggle-btn ${detailDraftPhotosPublic ? 'is-public' : 'is-private'}`;
  detailPhotosLockBtn.innerHTML = getLockButtonHtml(detailDraftPhotosPublic);
}

if (detailDateLockBtn) {
  detailDateLockBtn.addEventListener('click', () => {
    detailDraftDatePublic = !detailDraftDatePublic;
    syncDetailLockButtons(false);
    showToast(detailDraftDatePublic ? 'Quando reso pubblico' : 'Quando reso privato');
  });
}

if (detailNoteLockBtn) {
  detailNoteLockBtn.addEventListener('click', () => {
    detailDraftNotesPublic = !detailDraftNotesPublic;
    syncDetailLockButtons(false);
    showToast(detailDraftNotesPublic ? 'Nota resa pubblica' : 'Nota resa privata');
  });
}

if (detailPhotosLockBtn) {
  detailPhotosLockBtn.addEventListener('click', () => {
    detailDraftPhotosPublic = !detailDraftPhotosPublic;
    syncDetailLockButtons(false);
    showToast(detailDraftPhotosPublic ? 'Foto rese pubbliche' : 'Foto rese private');
  });
}

if (detailPhotoInput) {
  detailPhotoInput.addEventListener('change', async (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    for (const file of files) {
      if (detailDraftPhotos.length >= 6) {
        showToast('Massimo 6 foto per luogo');
        break;
      }
      try {
        const compressed = await compressPlacePhoto(file, 640);
        detailDraftPhotos.push(compressed);
      } catch {
        showToast('Errore caricamento foto');
      }
    }
    renderDetailPhotosGrid(false);
  });
}

function openDetailPage() {
  closeMobileDrawer();
  const activeList = getActivePlaces();
  const isFriend = Boolean(viewingProfile);

  if (selectedHighlightedPlaceId) {
    const place = activeList.find(p => p.id === selectedHighlightedPlaceId);
    if (!place) return;
    const flagHtml = getFlagImgHtml(place.countryName || place.name, place.countryCode);
    detailPageTitle.textContent = place.name;
    detailPageSubtitle.innerHTML = place.countryName
      ? `${flagHtml}<span>${place.countryName}</span>`
      : '';

    if (isFriend) {
      detailDateInput.value = place.datePublic ? (place.date || '') : '';
      detailDateInput.placeholder = place.datePublic ? '' : 'Quando privato';
      detailDateInput.readOnly = true;
      detailNoteInput.value = place.notesPublic ? (place.notes || 'Nessuna nota') : 'Nota privata';
      detailNoteInput.readOnly = true;
      detailDraftPhotos = place.photosPublic && Array.isArray(place.photos) ? [...place.photos] : [];
      detailOwnerActions.classList.add('hidden');
      detailFriendActions.classList.remove('hidden');
      btnDetailCopyVisited.onclick = () => copyFriendPlaceToOwn(place, 'visited');
      btnDetailCopyWishlist.onclick = () => copyFriendPlaceToOwn(place, 'wishlist');
    } else {
      detailDateInput.value = place.date || '';
      detailDateInput.placeholder = 'Es. Estate 2025 o 18/11/2026';
      detailDateInput.readOnly = false;
      detailNoteInput.value = place.notes || '';
      detailNoteInput.readOnly = false;
      detailDraftDatePublic = Boolean(place.datePublic);
      detailDraftNotesPublic = Boolean(place.notesPublic);
      detailDraftPhotosPublic = Boolean(place.photosPublic);
      detailDraftPhotos = Array.isArray(place.photos) ? [...place.photos] : [];
      detailOwnerActions.classList.remove('hidden');
      detailFriendActions.classList.add('hidden');
      btnDetailSave.textContent = 'Salva';
      btnDetailSave.classList.toggle('is-pink', place.status === 'visited');
    }

    syncDetailLockButtons(isFriend);
    renderDetailPhotosGrid(isFriend);
    detailPageOverlay.classList.remove('hidden');
    return;
  }

  if (!isFriend && pendingMapClickPlace && !pendingMapClickPlace.loading) {
    const flagHtml = getFlagImgHtml(
      pendingMapClickPlace.countryName || pendingMapClickPlace.name,
      pendingMapClickPlace.countryCode
    );
    detailPageTitle.textContent = pendingMapClickPlace.name;
    detailPageSubtitle.innerHTML = `
      <span class="callout-badge">${pendingMapClickPlace.levelLabel}</span>
      ${pendingMapClickPlace.countryName ? `${flagHtml}<span>${pendingMapClickPlace.countryName}</span>` : ''}
    `;
    detailDateInput.value = pendingMapClickPlace.date || '';
    detailDateInput.placeholder = 'Es. Estate 2025 o 18/11/2026';
    detailDateInput.readOnly = false;
    detailNoteInput.value = pendingMapClickPlace.notes || '';
    detailNoteInput.readOnly = false;
    detailDraftDatePublic = Boolean(pendingMapClickPlace.datePublic);
    detailDraftNotesPublic = Boolean(pendingMapClickPlace.notesPublic);
    detailDraftPhotosPublic = Boolean(pendingMapClickPlace.photosPublic);
    detailDraftPhotos = Array.isArray(pendingMapClickPlace.photos) ? [...pendingMapClickPlace.photos] : [];

    detailOwnerActions.classList.remove('hidden');
    detailFriendActions.classList.add('hidden');
    btnDetailSave.textContent = currentView === 'wishlist' ? 'Aggiungi a Wishlist' : 'Salva tra i Visitati';
    btnDetailSave.classList.toggle('is-pink', currentView !== 'wishlist');

    syncDetailLockButtons(false);
    renderDetailPhotosGrid(false);
    detailPageOverlay.classList.remove('hidden');
  }
}

function closeDetailPage() {
  if (!detailPageOverlay) return;
  detailPageOverlay.classList.add('hidden');
}

document.getElementById('btn-detail-back').addEventListener('click', closeDetailPage);
document.getElementById('btn-detail-cancel').addEventListener('click', closeDetailPage);

document.getElementById('detail-page-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (viewingProfile) return;

  const nextDate = detailDateInput.value.trim();
  const nextNotes = detailNoteInput.value.trim();

  if (selectedHighlightedPlaceId) {
    const idx = places.findIndex(p => p.id === selectedHighlightedPlaceId);
    if (idx !== -1) {
      places[idx].date = nextDate;
      places[idx].datePublic = detailDraftDatePublic;
      places[idx].notes = nextNotes;
      places[idx].notesPublic = detailDraftNotesPublic;
      places[idx].photos = [...detailDraftPhotos];
      places[idx].photosPublic = detailDraftPhotosPublic;
      closeDetailPage();
      renderApp();
      await syncUserCloudData();
      showToast('Dettagli luogo salvati');
    }
    return;
  }

  if (pendingMapClickPlace && !pendingMapClickPlace.loading) {
    pendingMapClickPlace.date = nextDate;
    pendingMapClickPlace.datePublic = detailDraftDatePublic;
    pendingMapClickPlace.notes = nextNotes;
    pendingMapClickPlace.notesPublic = detailDraftNotesPublic;
    pendingMapClickPlace.photos = [...detailDraftPhotos];
    pendingMapClickPlace.photosPublic = detailDraftPhotosPublic;
    closeDetailPage();
    await savePendingMapClickPlace(nextDate, nextNotes);
  }
});

// Search Boxes (Place Search on Own Maps)
function bindSearchBox(inputEl, resultsEl) {
  let timeoutId = null;

  inputEl.addEventListener('input', () => {
    clearTimeout(timeoutId);
    const queryStr = inputEl.value.trim();
    if (queryStr.length < 2) {
      resultsEl.classList.add('hidden');
      return;
    }

    timeoutId = setTimeout(() => {
      fetch(`https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&limit=6&accept-language=it&q=${encodeURIComponent(queryStr)}`)
        .then(res => res.json())
        .then(results => {
          resultsEl.innerHTML = '';
          if (results.length === 0) {
            resultsEl.classList.add('hidden');
            return;
          }
          results.forEach(item => {
            const li = document.createElement('li');
            const textSpan = document.createElement('span');
            textSpan.className = 'search-item-text';
            textSpan.textContent = item.display_name;
            li.appendChild(textSpan);

            const existing = findExistingSavedMatch(item);
            if (existing) {
              const badge = document.createElement('span');
              badge.className = existing.status === 'wishlist' ? 'search-saved-badge wishlist-badge' : 'search-saved-badge';
              badge.textContent = existing.status === 'wishlist' ? '✓ Wishlist' : '✓ Visitato';
              li.appendChild(badge);
            }

            li.addEventListener('click', () => {
              resultsEl.classList.add('hidden');
              inputEl.value = '';
              selectSearchResult(item);
            });
            resultsEl.appendChild(li);
          });
          resultsEl.classList.remove('hidden');
        });
    }, 400);
  });
}

bindSearchBox(document.getElementById('search-input'), document.getElementById('search-results'));
bindSearchBox(document.getElementById('mobile-search-input'), document.getElementById('mobile-search-results'));

function selectSearchResult(item) {
  if (viewingProfile) return;
  closeMobileDrawer();
  pendingMapClickPlace = null;

  const addr = item.address || {};
  const shortName = item.name || addr.city || addr.town || addr.village || addr.country || item.display_name.split(',')[0];
  const countryCode = (addr.country_code || '').toUpperCase();
  const countryName = addr.country || '';

  document.getElementById('selected-name').textContent = countryName ? `${shortName} — ${countryName}` : shortName;
  document.getElementById('place-lat').value = item.lat;
  document.getElementById('place-lon').value = item.lon;
  document.getElementById('place-country-code').value = countryCode;
  document.getElementById('place-country-name').value = countryName;

  document.getElementById('place-status').value = currentView === 'wishlist' ? 'wishlist' : 'visited';

  const lowerName = shortName.toLowerCase().trim();
  if (item.type === 'country' || item.addresstype === 'country' || normalizeMicrostate(lowerName)) {
    document.getElementById('place-type').value = 'stato';
  } else {
    document.getElementById('place-type').value = 'comune';
  }

  if (window.innerWidth <= 768) {
    isMobileListExpanded = true;
    applyMobileListCollapseState();
  }

  document.getElementById('place-form').classList.remove('hidden');
}

document.getElementById('btn-cancel').addEventListener('click', () => {
  document.getElementById('place-form').classList.add('hidden');
});

document.getElementById('place-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (viewingProfile) return;

  const fullTitle = document.getElementById('selected-name').textContent;
  const cleanName = fullTitle.split(' — ')[0];

  const newPlace = {
    id: Date.now().toString(),
    name: cleanName,
    lat: parseFloat(document.getElementById('place-lat').value),
    lon: parseFloat(document.getElementById('place-lon').value),
    countryCode: document.getElementById('place-country-code').value,
    countryName: document.getElementById('place-country-name').value,
    status: document.getElementById('place-status').value,
    type: document.getElementById('place-type').value,
    date: document.getElementById('place-date').value.trim(),
    datePublic: false,
    notes: document.getElementById('place-notes').value.trim(),
    notesPublic: false,
    photos: [],
    photosPublic: false
  };

  places.push(newPlace);
  expandGroupForPlace(newPlace);

  document.getElementById('place-form').reset();
  document.getElementById('place-form').classList.add('hidden');
  if (newPlace.type !== 'stato' && !Number.isNaN(newPlace.lat) && !Number.isNaN(newPlace.lon)) {
    const nextZoom = Math.max(map.getZoom(), MIN_CITY_ZOOM);
    map.setView([newPlace.lat, newPlace.lon], nextZoom);
  }
  renderApp();
  await syncUserCloudData();
});

async function deletePlace(id) {
  if (viewingProfile) return;
  if (selectedHighlightedPlaceId === id) {
    selectedHighlightedPlaceId = null;
  }
  places = places.filter(p => p.id !== id);
  renderApp();
  await syncUserCloudData();
}

// View Switching (5-Icon Navigation: cities, countries, wishlist, explore, profile)
const mapLayoutEl = document.getElementById('map-layout');
const explorePageEl = document.getElementById('explore-page');
const profilePageEl = document.getElementById('profile-page');
const mobileSearchWrapEl = document.getElementById('mobile-search-wrap');
const desktopSearchBoxEl = document.getElementById('desktop-search-box');
const friendBannerEl = document.getElementById('friend-banner');
const friendBannerAvatarEl = document.getElementById('friend-banner-avatar');
const friendBannerLabelEl = document.getElementById('friend-banner-label');

function syncNavButtonsState() {
  document.querySelectorAll('.tab').forEach(b => {
    b.classList.toggle('active', b.dataset.view === currentView);
  });
}

function updateTopbarChromeForView() {
  const isMapView = currentView === 'cities' || currentView === 'countries' || currentView === 'wishlist';
  const isFriend = Boolean(viewingProfile);

  mapLayoutEl.classList.toggle('hidden', !isMapView);
  explorePageEl.classList.toggle('hidden', currentView !== 'explore');
  profilePageEl.classList.toggle('hidden', currentView !== 'profile');

  if (mobileSearchWrapEl) {
    mobileSearchWrapEl.style.visibility = isMapView && !isFriend ? 'visible' : 'hidden';
  }
  if (desktopSearchBoxEl) {
    desktopSearchBoxEl.classList.toggle('hidden', isFriend);
  }

  if (isFriend && currentView !== 'explore') {
    friendBannerEl.classList.remove('hidden');
    const initial = getAvatarInitial(viewingProfile.username);
    if (viewingProfile.avatarDataUrl) {
      friendBannerAvatarEl.innerHTML = `<img src="${viewingProfile.avatarDataUrl}" alt="" />`;
    } else {
      friendBannerAvatarEl.textContent = initial;
    }
    friendBannerLabelEl.innerHTML = `Profilo di <strong>@${viewingProfile.username}</strong>`;
  } else {
    friendBannerEl.classList.add('hidden');
  }
}

function switchView(nextView) {
  currentView = nextView;
  pendingMapClickPlace = null;
  closeDetailPage();
  syncNavButtonsState();

  if (currentView !== 'countries') selectedHighlightedState = null;
  if (currentView === 'countries') selectedHighlightedPlaceId = null;

  closeMobileDrawer();
  renderApp();

  if (currentView === 'cities' || currentView === 'countries' || currentView === 'wishlist') {
    setTimeout(() => map.invalidateSize(), 60);
  }
}

document.querySelectorAll('.tab').forEach(btn => {
  btn.addEventListener('click', () => switchView(btn.dataset.view));
});

document.getElementById('btn-friend-view-profile').addEventListener('click', () => {
  switchView('profile');
});

document.getElementById('btn-friend-exit').addEventListener('click', () => {
  viewingProfile = null;
  selectedHighlightedPlaceId = null;
  selectedHighlightedState = null;
  expandedCountryGroups.clear();
  switchView('profile');
});

// Pie Charts
function setPieSlice(sliceId, ratio) {
  const circumference = 2 * Math.PI * 18;
  const clamped = Math.max(0, Math.min(1, ratio));
  const filled = clamped * circumference;
  const slice = document.getElementById(sliceId);
  if (slice) {
    slice.setAttribute('stroke-dasharray', `${filled.toFixed(1)} ${circumference.toFixed(1)}`);
  }
}

function getTinyMicrostateCoords(stateName) {
  const microKey = normalizeMicrostate(stateName);
  if (microKey && microstateCoords[microKey]) return microstateCoords[microKey];
  return null;
}

function closeSelectionCallout() {
  selectedHighlightedPlaceId = null;
  selectedHighlightedState = null;
  pendingMapClickPlace = null;
  renderApp();
}

async function savePendingMapClickPlace(overrideDate = null, overrideNotes = null) {
  if (!pendingMapClickPlace || pendingMapClickPlace.loading || viewingProfile) return;

  const dateInput = document.getElementById('callout-date-input');
  const noteInput = document.getElementById('callout-note-input');
  const targetStatus = currentView === 'wishlist' ? 'wishlist' : 'visited';

  const finalDate = overrideDate !== null
    ? overrideDate
    : (dateInput ? dateInput.value.trim() : (pendingMapClickPlace.date || ''));
  const finalNotes = overrideNotes !== null
    ? overrideNotes
    : (noteInput ? noteInput.value.trim() : (pendingMapClickPlace.notes || ''));

  const newPlace = {
    id: Date.now().toString(),
    name: pendingMapClickPlace.name,
    lat: pendingMapClickPlace.lat,
    lon: pendingMapClickPlace.lon,
    countryCode: pendingMapClickPlace.countryCode,
    countryName: pendingMapClickPlace.countryName,
    status: targetStatus,
    type: pendingMapClickPlace.type,
    date: finalDate,
    datePublic: Boolean(pendingMapClickPlace.datePublic),
    notes: finalNotes,
    notesPublic: Boolean(pendingMapClickPlace.notesPublic),
    photos: Array.isArray(pendingMapClickPlace.photos) ? [...pendingMapClickPlace.photos] : [],
    photosPublic: Boolean(pendingMapClickPlace.photosPublic)
  };

  places.push(newPlace);
  pendingMapClickPlace = null;
  selectedHighlightedPlaceId = newPlace.id;
  expandGroupForPlace(newPlace);

  renderApp();
  await syncUserCloudData();
}

async function savePlaceDetails(placeId) {
  if (viewingProfile) return;
  const dateInput = document.getElementById('callout-date-input');
  const noteInput = document.getElementById('callout-note-input');
  const idx = places.findIndex(p => p.id === placeId);
  if (idx === -1) return;

  if (dateInput) places[idx].date = dateInput.value.trim();
  if (noteInput) places[idx].notes = noteInput.value.trim();

  renderApp();
  await syncUserCloudData();
  showToast('Modifiche salvate');
}

// Desktop & Mobile Map Callout
function renderSelectionCallout() {
  const box = document.getElementById('selection-callout');
  if (!box) return;

  const palette = VIEW_PALETTE[currentView] || VIEW_PALETTE.cities;
  const isFriend = Boolean(viewingProfile);

  if (!isFriend && (currentView === 'cities' || currentView === 'wishlist') && pendingMapClickPlace) {
    if (pendingMapClickPlace.loading) {
      box.classList.remove('hidden');
      box.innerHTML = `
        <div class="callout-header">
          <span class="callout-title">Individuazione luogo...</span>
          <button type="button" class="callout-close" data-action="close-callout" aria-label="Chiudi">x</button>
        </div>
        <span class="callout-sub">Lettura posizione sulla mappa in corso</span>
      `;
      box.querySelector('[data-action="close-callout"]').addEventListener('click', closeSelectionCallout);
      return;
    }

    const flagHtml = getFlagImgHtml(
      pendingMapClickPlace.countryName || pendingMapClickPlace.name,
      pendingMapClickPlace.countryCode
    );
    const saveBtnLabel = currentView === 'wishlist' ? 'Aggiungi a Wishlist' : 'Salva tra i Visitati';
    const saveBtnClass = currentView === 'wishlist' ? 'callout-save' : 'callout-save is-pink';

    box.classList.remove('hidden');
    box.innerHTML = `
      <div class="callout-header">
        <span class="callout-title">${pendingMapClickPlace.name}</span>
        <button type="button" class="callout-close" data-action="close-callout" aria-label="Chiudi">x</button>
      </div>
      <div class="callout-sub-row">
        <span class="callout-badge">${pendingMapClickPlace.levelLabel}</span>
        ${pendingMapClickPlace.countryName ? `<span class="callout-sub" style="color:${palette.text};">${flagHtml}<span>${pendingMapClickPlace.countryName}</span></span>` : ''}
      </div>
      <div class="callout-desktop-fields">
        <div class="privacy-field-header">
          <label class="callout-label" for="callout-date-input">Quando</label>
          <button type="button" class="lock-toggle-btn ${pendingMapClickPlace.datePublic ? 'is-public' : 'is-private'}" data-action="toggle-pending-date-lock">
            ${getLockButtonHtml(Boolean(pendingMapClickPlace.datePublic))}
          </button>
        </div>
        <input id="callout-date-input" class="callout-input" type="text" value="${(pendingMapClickPlace.date || '').replace(/"/g, '&quot;')}" placeholder="Es. Estate 2025 o 18/11/2026" />
        <label class="callout-label" for="callout-note-input">Nota</label>
        <textarea id="callout-note-input" class="callout-textarea" rows="2" placeholder="Scrivi una nota su questo posto...">${pendingMapClickPlace.notes || ''}</textarea>
      </div>
      <div class="callout-actions">
        <button type="button" class="callout-dots-btn" data-action="open-detail-page" title="Dettagli, foto e privacy" aria-label="Apri dettagli">⋮</button>
        <button type="button" class="${saveBtnClass}" data-action="save-pending-place">${saveBtnLabel}</button>
      </div>
    `;
    box.querySelector('[data-action="open-detail-page"]').addEventListener('click', openDetailPage);
    box.querySelector('[data-action="close-callout"]').addEventListener('click', closeSelectionCallout);
    box.querySelector('[data-action="toggle-pending-date-lock"]').addEventListener('click', () => {
      pendingMapClickPlace.datePublic = !pendingMapClickPlace.datePublic;
      renderSelectionCallout();
    });
    box.querySelector('[data-action="save-pending-place"]').addEventListener('click', () => savePendingMapClickPlace());
    return;
  }

  if (currentView === 'countries' && selectedHighlightedState) {
    const activeList = getActivePlaces();
    const targetKey = canonicalStateKey(selectedHighlightedState);
    const matchingVisited = activeList.filter(p => {
      if (p.status !== 'visited') return false;
      const kCountry = canonicalStateKey(p.countryName);
      const kPlace = p.type === 'stato' ? canonicalStateKey(p.name) : '';
      return kCountry === targetKey || kPlace === targetKey;
    });
    const flagHtml = getFlagImgHtml(selectedHighlightedState);

    box.classList.remove('hidden');
    box.innerHTML = `
      <div class="callout-header">
        <span class="callout-title" style="color:${palette.text};">${flagHtml}<span>${selectedHighlightedState}</span></span>
        <button type="button" class="callout-close" data-action="close-callout" aria-label="Chiudi">x</button>
      </div>
      <span class="callout-sub">Stato visitato · ${matchingVisited.length} ${matchingVisited.length === 1 ? 'luogo salvato' : 'luoghi salvati'}</span>
      ${isFriend ? `
        <div class="callout-actions">
          <button type="button" class="callout-save is-pink" data-action="copy-state-visited">+ Nei miei Visitati</button>
          <button type="button" class="callout-save" data-action="copy-state-wishlist">+ Nella mia Wishlist</button>
        </div>
      ` : ''}
    `;
    box.querySelector('[data-action="close-callout"]').addEventListener('click', closeSelectionCallout);
    if (isFriend) {
      const sampleStatePlace = matchingVisited[0] || {
        name: selectedHighlightedState,
        countryName: selectedHighlightedState,
        countryCode: resolveIsoCode(selectedHighlightedState).toUpperCase(),
        type: 'stato',
        lat: 0,
        lon: 0
      };
      box.querySelector('[data-action="copy-state-visited"]').addEventListener('click', () => copyFriendPlaceToOwn(sampleStatePlace, 'visited'));
      box.querySelector('[data-action="copy-state-wishlist"]').addEventListener('click', () => copyFriendPlaceToOwn(sampleStatePlace, 'wishlist'));
    }
    return;
  }

  if ((currentView === 'cities' || currentView === 'wishlist') && selectedHighlightedPlaceId) {
    const activeList = getActivePlaces();
    const place = activeList.find(p => p.id === selectedHighlightedPlaceId);
    if (!place) {
      box.classList.add('hidden');
      box.innerHTML = '';
      return;
    }

    const flagHtml = getFlagImgHtml(place.countryName || place.name, place.countryCode);

    if (isFriend) {
      const visiblePhotos = place.photosPublic && Array.isArray(place.photos) ? place.photos : [];
      box.classList.remove('hidden');
      box.innerHTML = `
        <div class="callout-header">
          <span class="callout-title">${place.name}</span>
          <button type="button" class="callout-close" data-action="close-callout" aria-label="Chiudi">x</button>
        </div>
        ${place.countryName ? `<span class="callout-sub" style="color:${palette.text};">${flagHtml}<span>${place.countryName}</span></span>` : ''}
        <div class="callout-desktop-fields">
          ${place.datePublic && place.date ? `<span class="callout-sub">Quando: ${place.date}</span>` : ''}
          ${place.notesPublic && place.notes ? `<div class="callout-readonly-text">${place.notes}</div>` : ''}
          ${visiblePhotos.length > 0 ? `<div class="place-photos-grid" id="callout-friend-photos"></div>` : ''}
          <div class="callout-actions">
            <button type="button" class="callout-save is-pink" data-action="copy-place-visited">+ Visitati</button>
            <button type="button" class="callout-save" data-action="copy-place-wishlist">+ Wishlist</button>
          </div>
        </div>
        <div class="callout-mobile-dots-row">
          <button type="button" class="callout-dots-btn" data-action="open-detail-page" title="Dettagli e aggiungi alle tue liste" aria-label="Apri dettagli">⋮</button>
        </div>
      `;
      box.querySelector('[data-action="open-detail-page"]').addEventListener('click', openDetailPage);
      box.querySelector('[data-action="close-callout"]').addEventListener('click', closeSelectionCallout);
      const copyVisBtn = box.querySelector('[data-action="copy-place-visited"]');
      const copyWishBtn = box.querySelector('[data-action="copy-place-wishlist"]');
      if (copyVisBtn) copyVisBtn.addEventListener('click', () => copyFriendPlaceToOwn(place, 'visited'));
      if (copyWishBtn) copyWishBtn.addEventListener('click', () => copyFriendPlaceToOwn(place, 'wishlist'));

      const friendPhotosGrid = box.querySelector('#callout-friend-photos');
      if (friendPhotosGrid) {
        visiblePhotos.forEach(src => {
          const thumb = document.createElement('div');
          thumb.className = 'place-photo-thumb';
          const img = document.createElement('img');
          img.src = src;
          img.alt = 'Foto luogo';
          img.addEventListener('click', () => openLightbox(src));
          thumb.appendChild(img);
          friendPhotosGrid.appendChild(thumb);
        });
      }
      return;
    }

    const ownPhotos = Array.isArray(place.photos) ? place.photos : [];
    box.classList.remove('hidden');
    box.innerHTML = `
      <div class="callout-header">
        <span class="callout-title">${place.name}</span>
        <button type="button" class="callout-close" data-action="close-callout" aria-label="Chiudi">x</button>
      </div>
      ${place.countryName ? `<span class="callout-sub" style="color:${palette.text};">${flagHtml}<span>${place.countryName}</span></span>` : ''}
      <div class="callout-desktop-fields">
        <div class="privacy-field-header">
          <label class="callout-label" for="callout-date-input">Quando</label>
          <button type="button" class="lock-toggle-btn ${place.datePublic ? 'is-public' : 'is-private'}" data-action="toggle-date-lock">
            ${getLockButtonHtml(Boolean(place.datePublic))}
          </button>
        </div>
        <input id="callout-date-input" class="callout-input" type="text" value="${(place.date || '').replace(/"/g, '&quot;')}" placeholder="Es. Estate 2025 o 18/11/2026" />

        <div class="privacy-field-header">
          <label class="callout-label" for="callout-note-input">Nota</label>
          <button type="button" class="lock-toggle-btn ${place.notesPublic ? 'is-public' : 'is-private'}" data-action="toggle-note-lock">
            ${getLockButtonHtml(Boolean(place.notesPublic))}
          </button>
        </div>
        <textarea id="callout-note-input" class="callout-textarea" rows="2" placeholder="Scrivi una nota su questo posto...">${place.notes || ''}</textarea>

        <div class="privacy-field-header">
          <span class="callout-label">Foto (${ownPhotos.length}/6)</span>
          <button type="button" class="lock-toggle-btn ${place.photosPublic ? 'is-public' : 'is-private'}" data-action="toggle-photos-lock">
            ${getLockButtonHtml(Boolean(place.photosPublic))}
          </button>
        </div>
        <div id="callout-own-photos" class="place-photos-grid"></div>
        <label class="btn-ghost place-photo-upload-btn">
          + Aggiungi foto
          <input id="callout-photo-input" type="file" accept="image/*" multiple hidden />
        </label>

        <div class="callout-actions">
          <button type="button" class="callout-save" data-action="save-callout">Salva</button>
        </div>
      </div>
      <div class="callout-mobile-dots-row">
        <button type="button" class="callout-dots-btn" data-action="open-detail-page" title="Modifica dettagli, foto e privacy" aria-label="Apri dettagli">⋮</button>
      </div>
    `;

    box.querySelector('[data-action="open-detail-page"]').addEventListener('click', openDetailPage);
    box.querySelector('[data-action="close-callout"]').addEventListener('click', closeSelectionCallout);

    const dateLockBtn = box.querySelector('[data-action="toggle-date-lock"]');
    if (dateLockBtn) {
      dateLockBtn.addEventListener('click', async () => {
        const idx = places.findIndex(p => p.id === place.id);
        if (idx === -1) return;
        places[idx].datePublic = !places[idx].datePublic;
        renderSelectionCallout();
        await syncUserCloudData();
        showToast(places[idx].datePublic ? 'Quando reso pubblico' : 'Quando reso privato');
      });
    }

    const noteLockBtn = box.querySelector('[data-action="toggle-note-lock"]');
    if (noteLockBtn) {
      noteLockBtn.addEventListener('click', async () => {
        const idx = places.findIndex(p => p.id === place.id);
        if (idx === -1) return;
        places[idx].notesPublic = !places[idx].notesPublic;
        renderSelectionCallout();
        await syncUserCloudData();
        showToast(places[idx].notesPublic ? 'Nota resa pubblica' : 'Nota resa privata');
      });
    }

    const photosLockBtn = box.querySelector('[data-action="toggle-photos-lock"]');
    if (photosLockBtn) {
      photosLockBtn.addEventListener('click', async () => {
        const idx = places.findIndex(p => p.id === place.id);
        if (idx === -1) return;
        places[idx].photosPublic = !places[idx].photosPublic;
        renderSelectionCallout();
        await syncUserCloudData();
        showToast(places[idx].photosPublic ? 'Foto rese pubbliche' : 'Foto rese private');
      });
    }

    const ownPhotosGrid = box.querySelector('#callout-own-photos');
    if (ownPhotosGrid) {
      ownPhotos.forEach((src, pIdx) => {
        const thumb = document.createElement('div');
        thumb.className = 'place-photo-thumb';
        const img = document.createElement('img');
        img.src = src;
        img.alt = 'Foto luogo';
        img.addEventListener('click', () => openLightbox(src));
        thumb.appendChild(img);

        const rmBtn = document.createElement('button');
        rmBtn.type = 'button';
        rmBtn.className = 'place-photo-remove';
        rmBtn.textContent = 'x';
        rmBtn.addEventListener('click', async () => {
          const idx = places.findIndex(p => p.id === place.id);
          if (idx === -1) return;
          places[idx].photos.splice(pIdx, 1);
          renderSelectionCallout();
          await syncUserCloudData();
          showToast('Foto rimossa');
        });
        thumb.appendChild(rmBtn);
        ownPhotosGrid.appendChild(thumb);
      });
    }

    const calloutPhotoInput = box.querySelector('#callout-photo-input');
    if (calloutPhotoInput) {
      calloutPhotoInput.addEventListener('change', async (e) => {
        const files = Array.from(e.target.files || []);
        e.target.value = '';
        const idx = places.findIndex(p => p.id === place.id);
        if (idx === -1) return;
        if (!Array.isArray(places[idx].photos)) places[idx].photos = [];

        for (const file of files) {
          if (places[idx].photos.length >= 6) {
            showToast('Massimo 6 foto per luogo');
            break;
          }
          try {
            const compressed = await compressPlacePhoto(file, 640);
            places[idx].photos.push(compressed);
          } catch {
            showToast('Errore caricamento foto');
          }
        }
        renderSelectionCallout();
        await syncUserCloudData();
        showToast('Foto aggiunta al luogo');
      });
    }

    const saveCalloutBtn = box.querySelector('[data-action="save-callout"]');
    if (saveCalloutBtn) {
      saveCalloutBtn.addEventListener('click', () => savePlaceDetails(place.id));
    }
    return;
  }

  box.classList.add('hidden');
  box.innerHTML = '';
}

function toggleHighlightState(stateName) {
  const targetKey = canonicalStateKey(stateName);
  const currentKey = canonicalStateKey(selectedHighlightedState);

  if (currentKey && currentKey === targetKey) {
    selectedHighlightedState = null;
  } else {
    selectedHighlightedState = stateName;
  }

  renderApp();
}

function selectWithThresholdZoomPlace(placeId) {
  const activeList = getActivePlaces();
  const place = activeList.find(p => p.id === placeId);
  if (!place) return;

  pendingMapClickPlace = null;

  if (selectedHighlightedPlaceId === placeId) {
    selectedHighlightedPlaceId = null;
    renderApp();
    return;
  }

  selectedHighlightedPlaceId = placeId;
  expandGroupForPlace(place);

  if (!Number.isNaN(place.lat) && !Number.isNaN(place.lon)) {
    const targetZoom = Math.max(map.getZoom(), MIN_CITY_ZOOM);
    map.setView([place.lat, place.lon], targetZoom, { animate: true });
  }

  renderApp();
}

// Explore Users Page Logic
const exploreUserInput = document.getElementById('explore-user-input');
const exploreResultsList = document.getElementById('explore-results-list');
let exploreSearchTimeout = null;

async function searchUsersByUsername(prefixQuery = '') {
  if (!exploreResultsList) return;
  const cleanPrefix = sanitizeUsername(prefixQuery);
  exploreResultsList.innerHTML = '<span class="place-meta">Ricerca utenti...</span>';

  try {
    const usersCol = collection(db, 'users');
    let q;
    if (cleanPrefix) {
      q = query(
        usersCol,
        where('usernameLower', '>=', cleanPrefix),
        where('usernameLower', '<=', cleanPrefix + '\uf8ff'),
        limit(20)
      );
    } else {
      q = query(usersCol, where('isPublic', '==', true), limit(20));
    }

    const snap = await getDocs(q);
    exploreResultsList.innerHTML = '';

    const results = [];
    snap.forEach(docSnap => {
      if (docSnap.id !== currentUser?.uid) {
        results.push({ uid: docSnap.id, ...docSnap.data() });
      }
    });

    if (results.length === 0) {
      exploreResultsList.innerHTML = '<span class="place-meta">Nessun utente trovato.</span>';
      return;
    }

    results.forEach(u => {
      const uname = u.username || 'utente';
      const isPub = Boolean(u.isPublic);
      const card = document.createElement('div');
      card.className = 'user-result-card';

      const left = document.createElement('div');
      left.className = 'user-result-left';

      const avatar = document.createElement('div');
      avatar.className = 'user-result-avatar';
      if (u.avatarDataUrl) {
        avatar.innerHTML = `<img src="${u.avatarDataUrl}" alt="" />`;
      } else {
        avatar.textContent = getAvatarInitial(uname);
      }

      const meta = document.createElement('div');
      meta.className = 'user-result-meta';
      meta.innerHTML = `
        <span class="user-result-name">@${uname}</span>
        <span class="user-result-bio">${isPub ? (u.bio || 'Profilo pubblico') : 'Account privato'}</span>
      `;

      left.appendChild(avatar);
      left.appendChild(meta);
      card.appendChild(left);

      if (isPub) {
        const openBtn = document.createElement('button');
        openBtn.type = 'button';
        openBtn.className = 'btn-primary';
        openBtn.textContent = 'Vedi profilo';
        openBtn.addEventListener('click', () => {
          viewingProfile = {
            uid: u.uid,
            username: uname,
            bio: u.bio || '',
            avatarDataUrl: u.avatarDataUrl || '',
            top3: Array.isArray(u.top3) ? u.top3 : ['', '', ''],
            places: Array.isArray(u.places) ? u.places : []
          };
          selectedHighlightedPlaceId = null;
          selectedHighlightedState = null;
          expandedCountryGroups.clear();
          switchView('profile');
        });
        card.appendChild(openBtn);
      } else {
        const privTag = document.createElement('span');
        privTag.className = 'user-private-tag';
        privTag.textContent = 'Privato';
        card.appendChild(privTag);
      }

      exploreResultsList.appendChild(card);
    });
  } catch {
    exploreResultsList.innerHTML = '<span class="place-meta">Impossibile caricare gli utenti ora.</span>';
  }
}

if (exploreUserInput) {
  exploreUserInput.addEventListener('input', () => {
    clearTimeout(exploreSearchTimeout);
    exploreSearchTimeout = setTimeout(() => {
      searchUsersByUsername(exploreUserInput.value);
    }, 300);
  });
}

// Profile Page Logic (Own & Friend Public Profile)
const profileHeroAvatarBtn = document.getElementById('profile-hero-avatar-btn');
const profileHeroUsername = document.getElementById('profile-hero-username');
const profileVisibilityBadge = document.getElementById('profile-visibility-badge');
const profileStatStates = document.getElementById('profile-stat-states');
const profileStatCities = document.getElementById('profile-stat-cities');
const profileStatWishlist = document.getElementById('profile-stat-wishlist');
const btnProfileOpenAccount = document.getElementById('btn-profile-open-account');

const btnEditBio = document.getElementById('btn-edit-bio');
const profileBioDisplay = document.getElementById('profile-bio-display');
const profileBioForm = document.getElementById('profile-bio-form');
const profileBioInput = document.getElementById('profile-bio-input');
const btnCancelBio = document.getElementById('btn-cancel-bio');

const btnEditTop3 = document.getElementById('btn-edit-top3');
const profileTop3List = document.getElementById('profile-top3-list');
const profileTop3Form = document.getElementById('profile-top3-form');
const top3Slot1 = document.getElementById('top3-slot-1');
const top3Slot2 = document.getElementById('top3-slot-2');
const top3Slot3 = document.getElementById('top3-slot-3');
const btnCancelTop3 = document.getElementById('btn-cancel-top3');

function renderProfilePage() {
  const isFriend = Boolean(viewingProfile);
  const targetUsername = isFriend ? viewingProfile.username : userUsername;
  const targetAvatar = isFriend ? viewingProfile.avatarDataUrl : userAvatarDataUrl;
  const targetBio = isFriend ? viewingProfile.bio : userBio;
  const targetTop3 = isFriend ? viewingProfile.top3 : userTop3;
  const targetPlaces = getActivePlaces();

  const visitedList = targetPlaces.filter(p => p.status === 'visited');
  const wishlistList = targetPlaces.filter(p => p.status === 'wishlist');
  const statesCount = getUniqueStatesMap(visitedList).size;
  const citiesCount = visitedList.filter(isCityOrMicrostateEntry).length;

  if (targetAvatar) {
    profileHeroAvatarBtn.innerHTML = `<img src="${targetAvatar}" alt="Foto profilo" />`;
    profileHeroAvatarBtn.onclick = () => openLightbox(targetAvatar);
  } else {
    profileHeroAvatarBtn.textContent = getAvatarInitial(targetUsername);
    profileHeroAvatarBtn.onclick = null;
  }

  profileHeroUsername.textContent = `@${targetUsername || 'utente'}`;
  profileStatStates.textContent = String(statesCount);
  profileStatCities.textContent = String(citiesCount);
  profileStatWishlist.textContent = String(wishlistList.length);

  if (isFriend) {
    profileVisibilityBadge.textContent = 'Pubblico';
    profileVisibilityBadge.classList.add('is-public');
    btnProfileOpenAccount.classList.add('hidden');
    btnEditBio.classList.add('hidden');
    btnEditTop3.classList.add('hidden');
    profileBioForm.classList.add('hidden');
    profileTop3Form.classList.add('hidden');
  } else {
    profileVisibilityBadge.textContent = userIsPublic ? 'Pubblico' : 'Privato';
    profileVisibilityBadge.classList.toggle('is-public', userIsPublic);
    btnProfileOpenAccount.classList.remove('hidden');
    btnEditBio.classList.remove('hidden');
    btnEditTop3.classList.remove('hidden');
  }

  profileBioDisplay.textContent = targetBio ? targetBio : 'Nessuna biografia inserita.';

  profileTop3List.innerHTML = '';
  const validTop3Items = (targetTop3 || [])
    .map(placeId => visitedList.find(p => p.id === placeId))
    .filter(Boolean);

  if (validTop3Items.length === 0) {
    profileTop3List.innerHTML = '<span class="place-meta">Nessun posto selezionato nella Top 3.</span>';
  } else {
    validTop3Items.forEach((place, idx) => {
      const flagHtml = getFlagImgHtml(place.countryName || place.name, place.countryCode);
      const row = document.createElement('div');
      row.className = 'top3-item';
      row.innerHTML = `
        <span class="top3-rank">${idx + 1}</span>
        ${flagHtml}
        <div>
          <div class="top3-place-name">${place.name}</div>
          ${place.countryName && place.countryName !== place.name ? `<div class="top3-place-sub">${place.countryName}</div>` : ''}
        </div>
      `;
      profileTop3List.appendChild(row);
    });
  }
}

if (btnEditBio) {
  btnEditBio.addEventListener('click', () => {
    if (viewingProfile) return;
    profileBioInput.value = userBio || '';
    profileBioDisplay.classList.add('hidden');
    profileBioForm.classList.remove('hidden');
  });
}

if (btnCancelBio) {
  btnCancelBio.addEventListener('click', () => {
    profileBioForm.classList.add('hidden');
    profileBioDisplay.classList.remove('hidden');
  });
}

if (profileBioForm) {
  profileBioForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (viewingProfile) return;
    userBio = profileBioInput.value.trim();
    profileBioForm.classList.add('hidden');
    profileBioDisplay.classList.remove('hidden');
    renderProfilePage();
    await syncUserCloudData();
    showToast('Biografia aggiornata');
  });
}

if (btnEditTop3) {
  btnEditTop3.addEventListener('click', () => {
    if (viewingProfile) return;
    const visitedList = places
      .filter(p => p.status === 'visited')
      .sort((a, b) => (a.name || '').localeCompare(b.name || '', 'it'));

    [top3Slot1, top3Slot2, top3Slot3].forEach((sel, idx) => {
      sel.innerHTML = '<option value="">— Nessuno —</option>';
      visitedList.forEach(p => {
        const opt = document.createElement('option');
        opt.value = p.id;
        opt.textContent = p.countryName && p.countryName !== p.name
          ? `${p.name} (${p.countryName})`
          : p.name;
        if (userTop3[idx] === p.id) opt.selected = true;
        sel.appendChild(opt);
      });
    });

    profileTop3List.classList.add('hidden');
    profileTop3Form.classList.remove('hidden');
  });
}

if (btnCancelTop3) {
  btnCancelTop3.addEventListener('click', () => {
    profileTop3Form.classList.add('hidden');
    profileTop3List.classList.remove('hidden');
  });
}

if (profileTop3Form) {
  profileTop3Form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (viewingProfile) return;
    userTop3 = [top3Slot1.value, top3Slot2.value, top3Slot3.value];
    profileTop3Form.classList.add('hidden');
    profileTop3List.classList.remove('hidden');
    renderProfilePage();
    await syncUserCloudData();
    showToast('Top 3 salvata');
  });
}

// Main Render Loop
function renderApp() {
  updateTopbarChromeForView();

  markersLayer.clearLayers();
  microstateHighlightLayer.clearLayers();
  previewPinLayer.clearLayers();
  if (geoLayer) {
    map.removeLayer(geoLayer);
    geoLayer = null;
  }

  const activePlaces = getActivePlaces();
  const isFriend = Boolean(viewingProfile);
  const visitedPlaces = activePlaces.filter(p => p.status === 'visited');
  const wishlistPlaces = activePlaces.filter(p => p.status === 'wishlist');
  const combinedPlaces = activePlaces.filter(p => p.status === 'visited' || p.status === 'wishlist');

  const visitedStatesMap = getUniqueStatesMap(visitedPlaces);
  const visitedStateKeys = new Set(visitedStatesMap.keys());
  const matchedCountriesCount = Math.min(TOTAL_COUNTRIES, visitedStateKeys.size);

  const ratio = TOTAL_COUNTRIES > 0 ? matchedCountriesCount / TOTAL_COUNTRIES : 0;
  const percentage = (ratio * 100).toFixed(1);

  const mainSlice = document.getElementById('pie-slice');
  if (mainSlice) {
    mainSlice.setAttribute('stroke', currentView === 'countries' ? '#f97316' : '#e11d8a');
  }

  const statPercentEl = document.getElementById('stat-percent');
  const statCountriesEl = document.getElementById('stat-countries');
  const pieColor = currentView === 'countries' ? '#ea580c' : '#db2777';
  statPercentEl.textContent = `${percentage}%`;
  statCountriesEl.textContent = `${matchedCountriesCount} / ${TOTAL_COUNTRIES} Stati`;
  statPercentEl.style.color = pieColor;
  statCountriesEl.style.color = pieColor;
  document.getElementById('stat-places').textContent = `${visitedPlaces.length} luoghi visitati`;
  setPieSlice('pie-slice', ratio);

  const visitedPieBox = document.getElementById('visited-pie-box');
  const wishlistPieBox = document.getElementById('wishlist-pie-box');
  wishlistPieBox.classList.remove('hidden');

  if (currentView === 'wishlist') {
    const combinedStatesMap = getUniqueStatesMap(combinedPlaces);
    const combinedCount = Math.min(TOTAL_COUNTRIES, combinedStatesMap.size);
    const combinedRatio = TOTAL_COUNTRIES > 0 ? combinedCount / TOTAL_COUNTRIES : 0;
    const combinedPercent = (combinedRatio * 100).toFixed(1);

    wishlistPieBox.classList.remove('is-inactive');
    if (window.innerWidth <= 768) {
      visitedPieBox.classList.add('is-inactive');
    } else {
      visitedPieBox.classList.remove('is-inactive');
    }
    document.getElementById('wishlist-stat-percent').textContent = `${combinedPercent}%`;
    document.getElementById('wishlist-stat-countries').textContent = `${combinedCount} / ${TOTAL_COUNTRIES} Stati`;
    setPieSlice('wishlist-pie-slice', combinedRatio);
  } else {
    visitedPieBox.classList.remove('is-inactive');
    wishlistPieBox.classList.add('is-inactive');
  }

  if (currentView === 'profile') {
    renderProfilePage();
    return;
  }

  if (currentView === 'explore') {
    searchUsersByUsername(exploreUserInput ? exploreUserInput.value : '');
    return;
  }

  const sortedStatesList = Array.from(visitedStatesMap.values()).sort((a, b) =>
    a.localeCompare(b, 'it')
  );

  if (currentView === 'cities') {
    const cities = visitedPlaces.filter(isCityOrMicrostateEntry);
    cities.forEach(place => {
      addMarkerToMap(place, getPlaceMarkerIcon(place, 'visited'));
    });
    renderGroupedByCountryList(cities, 'Città e comuni', 'cities');
  }

  if (currentView === 'countries') {
    if (countriesGeoJSON) {
      geoLayer = L.geoJSON(countriesGeoJSON, {
        smoothFactor: 0.4,
        style: feature => {
          const geoName = feature.properties.name || '';
          const geoKey = canonicalStateKey(geoName);
          const visited = Boolean(geoKey && visitedStateKeys.has(geoKey));
          const isHighlighted =
            Boolean(selectedHighlightedState) && matchesSingleStateName(geoName, selectedHighlightedState);

          if (!visited) {
            return {
              fillColor: '#f4f2ec',
              weight: 1,
              opacity: 1,
              color: '#d6cfc2',
              fillOpacity: 0.45
            };
          }

          if (isFriend) {
            return {
              fillColor: isHighlighted ? '#71717a' : '#a1a1aa',
              weight: isHighlighted ? 2.5 : 1.5,
              opacity: 1,
              color: '#ea580c',
              fillOpacity: isHighlighted ? 0.78 : (selectedHighlightedState ? 0.35 : 0.6)
            };
          }

          if (isHighlighted) {
            return {
              fillColor: '#ea580c',
              weight: 2.5,
              opacity: 1,
              color: '#9a3412',
              fillOpacity: 0.85
            };
          }

          return {
            fillColor: '#f97316',
            weight: 1,
            opacity: 1,
            color: '#ea580c',
            fillOpacity: selectedHighlightedState ? 0.28 : 0.55
          };
        },
        onEachFeature: (feature, layer) => {
          layer.bindPopup(`<strong>${feature.properties.name}</strong>`);
          layer.on('click', (ev) => {
            L.DomEvent.stopPropagation(ev);
            const geoName = feature.properties.name || '';
            const geoKey = canonicalStateKey(geoName);
            const visited = Boolean(geoKey && visitedStateKeys.has(geoKey));
            if (visited) {
              const matchedLabel =
                sortedStatesList.find(s => matchesSingleStateName(geoName, s)) || geoName;
              toggleHighlightState(matchedLabel);
            }
          });
        }
      }).addTo(map);
    }

    if (selectedHighlightedState && isTinyMicrostate(selectedHighlightedState)) {
      const coords = getTinyMicrostateCoords(selectedHighlightedState);
      if (coords) {
        const pulseMarker = L.circleMarker(coords, {
          radius: 10,
          color: isFriend ? '#ea580c' : '#9a3412',
          weight: 2.5,
          fillColor: isFriend ? '#71717a' : '#ea580c',
          fillOpacity: 0.85
        }).addTo(microstateHighlightLayer);
        pulseMarker.bindPopup(`<strong>${selectedHighlightedState}</strong>`);
      }
    }

    renderStatesSidebarList(sortedStatesList);
  }

  if (currentView === 'wishlist') {
    wishlistPlaces.forEach(place => {
      addMarkerToMap(place, getPlaceMarkerIcon(place, 'wishlist'));
    });
    renderGroupedByCountryList(wishlistPlaces, 'Wishlist', 'wishlist');
  }

  if (!isFriend && (currentView === 'cities' || currentView === 'wishlist') && pendingMapClickPlace) {
    L.marker([pendingMapClickPlace.lat, pendingMapClickPlace.lon], {
      icon: previewCandidateIcon,
      interactive: false
    }).addTo(previewPinLayer);
  }

  renderSelectionCallout();
}

function renderStatesSidebarList(stateNames) {
  const listTitleEl = document.getElementById('list-title');
  listTitleEl.textContent = `Stati (${stateNames.length})`;
  listTitleEl.style.color = VIEW_PALETTE.countries.text;
  const ul = document.getElementById('places-list');
  ul.innerHTML = '';

  if (stateNames.length === 0) {
    const li = document.createElement('li');
    li.className = 'place-item';
    li.innerHTML = `<span class="place-meta">Nessuno Stato registrato al momento.</span>`;
    ul.appendChild(li);
    return;
  }

  stateNames.forEach(stateName => {
    const isSelected =
      Boolean(selectedHighlightedState) &&
      canonicalStateKey(selectedHighlightedState) === canonicalStateKey(stateName);
    const flagHtml = getFlagImgHtml(stateName);

    const li = document.createElement('li');
    li.className = 'place-item';
    if (isSelected) {
      li.style.borderColor = '#a1a1aa';
      li.style.background = '#f4f4f5';
    }

    const infoDiv = document.createElement('div');
    infoDiv.className = 'place-info';
    infoDiv.innerHTML = `
      <strong class="state-row-title state-name-orange ${isSelected ? 'is-selected' : ''}" title="${stateName}">
        ${flagHtml}
        <span>${stateName}</span>
      </strong>
    `;
    infoDiv.addEventListener('click', () => toggleHighlightState(stateName));

    li.appendChild(infoDiv);
    ul.appendChild(li);
  });
}

function addMarkerToMap(place, icon) {
  const marker = L.marker([place.lat, place.lon], { icon }).addTo(markersLayer);
  marker.on('click', (ev) => {
    L.DomEvent.stopPropagation(ev);
    pendingMapClickPlace = null;
    selectedHighlightedPlaceId = place.id;
    expandGroupForPlace(place);
    renderApp();
  });
}

function renderGroupedByCountryList(list, title, viewKey) {
  const isFriend = Boolean(viewingProfile);
  const palette = VIEW_PALETTE[viewKey] || VIEW_PALETTE.cities;
  const listTitleEl = document.getElementById('list-title');
  listTitleEl.textContent = `${title} (${list.length})`;
  listTitleEl.style.color = palette.text;

  const ul = document.getElementById('places-list');
  ul.innerHTML = '';

  if (list.length === 0) {
    const li = document.createElement('li');
    li.className = 'place-item';
    li.innerHTML = `<span class="place-meta">Nessun luogo presente.</span>`;
    ul.appendChild(li);
    return;
  }

  const groupsMap = new Map();

  list.forEach(place => {
    const countryLabel = getPlaceCountryLabel(place);
    const groupKey = canonicalStateKey(countryLabel) || countryLabel.toLowerCase();

    if (!groupsMap.has(groupKey)) {
      groupsMap.set(groupKey, {
        stateId: `${viewKey}:${groupKey}`,
        label: countryLabel,
        countryCode: place.countryCode || '',
        items: []
      });
    } else if (!groupsMap.get(groupKey).countryCode && place.countryCode) {
      groupsMap.get(groupKey).countryCode = place.countryCode;
    }
    groupsMap.get(groupKey).items.push(place);
  });

  const sortedGroups = Array.from(groupsMap.values()).sort((a, b) =>
    a.label.localeCompare(b.label, 'it')
  );

  const accentBorder = '#a1a1aa';
  const accentBg = viewKey === 'wishlist' ? '#ecfdf5' : '#fdf2f8';
  const accentText = viewKey === 'wishlist' ? '#065f46' : '#9d174d';

  sortedGroups.forEach(group => {
    const sortedItems = [...group.items].sort((a, b) =>
      (a.name || '').localeCompare(b.name || '', 'it')
    );

    const isExpanded = expandedCountryGroups.has(group.stateId);
    const flagHtml = getFlagImgHtml(group.label, group.countryCode);

    const groupLi = document.createElement('li');
    groupLi.className = 'country-group';

    const headerBtn = document.createElement('button');
    headerBtn.type = 'button';
    headerBtn.className = `country-group-header ${palette.groupClass}`;
    headerBtn.setAttribute('aria-expanded', String(isExpanded));
    headerBtn.title = `${group.label} (${sortedItems.length})`;
    headerBtn.innerHTML = `
      <span class="country-header-left">
        <span class="country-chevron">${isExpanded ? '▾' : '▸'}</span>
        ${flagHtml}
        <span class="country-name-label">${group.label}</span>
      </span>
      <span class="country-count-badge">${sortedItems.length}</span>
    `;
    headerBtn.addEventListener('click', () => {
      if (sidebarEl && sidebarEl.classList.contains('is-compact')) {
        setSidebarWidth(lastExpandedSidebarW > SIDEBAR_COMPACT_THRESHOLD ? lastExpandedSidebarW : SIDEBAR_DEFAULT_W);
        expandedCountryGroups.add(group.stateId);
        renderApp();
        return;
      }
      if (expandedCountryGroups.has(group.stateId)) {
        expandedCountryGroups.delete(group.stateId);
      } else {
        expandedCountryGroups.add(group.stateId);
      }
      renderApp();
    });
    groupLi.appendChild(headerBtn);

    if (isExpanded) {
      const itemsUl = document.createElement('ul');
      itemsUl.className = 'country-group-items';

      sortedItems.forEach(place => {
        const isSelected = place.id === selectedHighlightedPlaceId;
        const itemLi = document.createElement('li');
        itemLi.className = 'place-item';
        if (isSelected) {
          itemLi.style.borderColor = accentBorder;
          itemLi.style.background = accentBg;
        }

        const infoDiv = document.createElement('div');
        infoDiv.className = 'place-info';
        const showDate = isFriend ? (place.datePublic && place.date) : place.date;
        infoDiv.innerHTML = `
          <strong style="${isSelected ? `color:${accentText};font-weight:500;` : ''}">${place.name}</strong>
          ${showDate ? `<span class="place-meta">${place.date}</span>` : ''}
        `;
        infoDiv.addEventListener('click', () => selectWithThresholdZoomPlace(place.id));
        itemLi.appendChild(infoDiv);

        if (isFriend) {
          const addBtn = document.createElement('button');
          addBtn.type = 'button';
          addBtn.className = 'delete-btn';
          addBtn.style.color = viewKey === 'wishlist' ? '#059669' : '#db2777';
          addBtn.textContent = '+ Salva';
          addBtn.addEventListener('click', () => copyFriendPlaceToOwn(place, viewKey === 'wishlist' ? 'wishlist' : 'visited'));
          itemLi.appendChild(addBtn);
        } else {
          const delBtn = document.createElement('button');
          delBtn.type = 'button';
          delBtn.className = 'delete-btn';
          delBtn.textContent = 'Elimina';
          delBtn.addEventListener('click', () => deletePlace(place.id));
          itemLi.appendChild(delBtn);
        }

        itemsUl.appendChild(itemLi);
      });

      groupLi.appendChild(itemsUl);
    }

    ul.appendChild(groupLi);
  });
}

// Export / Import JSON
function exportPlacesJson() {
  closeDesktopMenu();
  closeMobileDrawer();
  const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(places, null, 2));
  const downloadAnchor = document.createElement('a');
  downloadAnchor.setAttribute("href", dataStr);
  downloadAnchor.setAttribute("download", "backup-viaggi.json");
  document.body.appendChild(downloadAnchor);
  downloadAnchor.click();
  downloadAnchor.remove();
}

async function importPlacesFile(file) {
  if (!file) return;
  const reader = new FileReader();
  reader.onload = async (event) => {
    try {
      const imported = JSON.parse(event.target.result);
      if (Array.isArray(imported)) {
        places = imported;
        selectedHighlightedPlaceId = null;
        selectedHighlightedState = null;
        pendingMapClickPlace = null;
        expandedCountryGroups.clear();
        renderApp();
        await syncUserCloudData();
        showToast("Backup importato nel cloud");
      }
    } catch {
      showToast("File JSON non valido");
    }
  };
  reader.readAsText(file);
}

document.getElementById('btn-export-desktop').addEventListener('click', exportPlacesJson);
document.getElementById('btn-export-mobile').addEventListener('click', exportPlacesJson);

document.getElementById('btn-import-desktop').addEventListener('change', async (e) => {
  closeDesktopMenu();
  await importPlacesFile(e.target.files[0]);
  e.target.value = '';
});

const fileImportMobile = document.getElementById('file-import-mobile');
document.getElementById('btn-import-mobile').addEventListener('click', () => {
  fileImportMobile.click();
});
fileImportMobile.addEventListener('change', async (e) => {
  await importPlacesFile(e.target.files[0]);
  e.target.value = '';
  closeMobileDrawer();
});