import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getAuth,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  updatePassword,
  sendPasswordResetEmail,
  EmailAuthProvider,
  reauthenticateWithCredential
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  getFirestore,
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  deleteDoc,
  onSnapshot,
  query,
  orderBy,
  limit
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyCFBP2d4WrhRSODgU5cLvSvOI9NVJXv-GQ",
  authDomain: "saudar-640d5.firebaseapp.com",
  projectId: "saudar-640d5",
  storageBucket: "saudar-640d5.firebasestorage.app",
  messagingSenderId: "143462619088",
  appId: "1:143462619088:web:eded5d361bf04dbb35cbd5"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

const TOTAL_COUNTRIES = 195;
const PIE_RADIUS = 18;
const PIE_CIRCUMFERENCE = 2 * Math.PI * PIE_RADIUS;

const LOCK_CLOSED_SVG = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect><path d="M7 11V7a5 5 0 0 1 10 0v4"></path></svg>`;
const LOCK_OPEN_SVG = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect><path d="M7 11V7a5 5 0 0 1 9.9-1"></path></svg>`;

function decodeTopoJson(topology, objectName) {
  const obj = topology.objects[objectName];
  if (!obj) return { type: "FeatureCollection", features: [] };
  const transform = topology.transform;
  const arcs = topology.arcs.map((arc) => {
    let x = 0;
    let y = 0;
    return arc.map((pt) => {
      x += pt[0];
      y += pt[1];
      if (transform) {
        return [
          x * transform.scale[0] + transform.translate[0],
          y * transform.scale[1] + transform.translate[1]
        ];
      }
      return [x, y];
    });
  });

  function stitchRing(arcRefs) {
    const coords = [];
    arcRefs.forEach((ref) => {
      const idx = ref < 0 ? ~ref : ref;
      const pts = arcs[idx];
      if (!pts) return;
      const ordered = ref < 0 ? pts.slice().reverse() : pts;
      ordered.forEach((p, i) => {
        if (i === 0 && coords.length > 0) return;
        coords.push(p);
      });
    });
    return coords;
  }

  function convertGeom(geom) {
    if (!geom) return null;
    if (geom.type === "Polygon") {
      return { type: "Polygon", coordinates: geom.arcs.map(stitchRing) };
    }
    if (geom.type === "MultiPolygon") {
      return {
        type: "MultiPolygon",
        coordinates: geom.arcs.map((poly) => poly.map(stitchRing))
      };
    }
    return null;
  }

  const features = (obj.geometries || [])
    .map((g) => ({
      type: "Feature",
      id: g.id,
      properties: g.properties || {},
      geometry: convertGeom(g)
    }))
    .filter((f) => f.geometry);

  return { type: "FeatureCollection", features };
}

// Elementi Auth & Onboarding
const authScreen = document.getElementById("auth-screen");
const authForm = document.getElementById("auth-form");
const authEmailInput = document.getElementById("auth-email");
const authPasswordInput = document.getElementById("auth-password");
const authSubtitle = document.getElementById("auth-subtitle");
const authSubmitBtn = document.getElementById("auth-submit-btn");
const authSwitchText = document.getElementById("auth-switch-text");
const authSwitchBtn = document.getElementById("auth-switch-btn");
const authError = document.getElementById("auth-error");
const authForgotBtn = document.getElementById("auth-forgot-btn");

const onboardingModal = document.getElementById("onboarding-modal");
const onboardingForm = document.getElementById("onboarding-form");
const onboardingUsernameInput = document.getElementById("onboarding-username");
const onboardingAvatarPreview = document.getElementById("onboarding-avatar-preview");
const onboardingAvatarInput = document.getElementById("onboarding-avatar-input");
const btnOnboardingSkipAvatar = document.getElementById("btn-onboarding-skip-avatar");
const onboardingBioInput = document.getElementById("onboarding-bio");
const onboardingError = document.getElementById("onboarding-error");
const btnOnboardingSkipOptional = document.getElementById("btn-onboarding-skip-optional");

// Elementi Principali
const appShell = document.getElementById("app-shell");
const toastBanner = document.getElementById("toast-banner");
const btnMenuToggle = document.getElementById("btn-menu-toggle");
const btnExploreDrawerToggle = document.getElementById("btn-explore-drawer-toggle");
const mobileDrawer = document.getElementById("mobile-drawer");
const mobileAvatarBtn = document.getElementById("mobile-avatar-btn");
const mobileDrawerUsername = document.getElementById("mobile-drawer-username");
const btnAccountMobile = document.getElementById("btn-account-mobile");
const btnExportMobile = document.getElementById("btn-export-mobile");
const btnImportMobile = document.getElementById("btn-import-mobile");
const fileImportMobile = document.getElementById("file-import-mobile");
const btnLogoutMobile = document.getElementById("btn-logout-mobile");

const desktopAvatarBtn = document.getElementById("desktop-avatar-btn");
const btnDesktopMenuToggle = document.getElementById("btn-desktop-menu-toggle");
const desktopMenuDropdown = document.getElementById("desktop-menu-dropdown");
const btnAccountDesktop = document.getElementById("btn-account-desktop");
const btnExportDesktop = document.getElementById("btn-export-desktop");
const btnImportDesktop = document.getElementById("btn-import-desktop");
const btnLogoutDesktop = document.getElementById("btn-logout-desktop");

const btnOpenPostModal = document.getElementById("btn-open-post-modal");

const friendBanner = document.getElementById("friend-banner");
const friendBannerAvatar = document.getElementById("friend-banner-avatar");
const friendBannerLabel = document.getElementById("friend-banner-label");
const btnFriendViewProfile = document.getElementById("btn-friend-view-profile");
const btnFriendExit = document.getElementById("btn-friend-exit");

// Vista Mappa
const mapLayout = document.getElementById("map-layout");
const sidebar = document.getElementById("sidebar");
const sidebarResizer = document.getElementById("sidebar-resizer");
const listToggleBtn = document.getElementById("list-toggle-btn");
const listCollapsibleBody = document.getElementById("list-collapsible-body");
const listDropdownChevron = document.getElementById("list-dropdown-chevron");

const searchInput = document.getElementById("search-input");
const searchResults = document.getElementById("search-results");
const mobileSearchInput = document.getElementById("mobile-search-input");
const mobileSearchResults = document.getElementById("mobile-search-results");

const placeForm = document.getElementById("place-form");
const selectedNameEl = document.getElementById("selected-name");
const placeLatInput = document.getElementById("place-lat");
const placeLonInput = document.getElementById("place-lon");
const placeCountryCodeInput = document.getElementById("place-country-code");
const placeCountryNameInput = document.getElementById("place-country-name");
const placeStatusInput = document.getElementById("place-status");
const placeTypeInput = document.getElementById("place-type");
const placeDateInput = document.getElementById("place-date");
const placeDateLockBtn = document.getElementById("place-date-lock-btn");
const placeNotesInput = document.getElementById("place-notes");
const placeNoteLockBtn = document.getElementById("place-note-lock-btn");
const btnCancel = document.getElementById("btn-cancel");

const placesListEl = document.getElementById("places-list");
const listTitleEl = document.getElementById("list-title");
const statCountriesEl = document.getElementById("stat-countries");
const statPlacesEl = document.getElementById("stat-places");
const statPercentEl = document.getElementById("stat-percent");
const pieSliceEl = document.getElementById("pie-slice");
const visitedPieBoxEl = document.getElementById("visited-pie-box");
const wishlistPieBoxEl = document.getElementById("wishlist-pie-box");
const wishlistPieSliceEl = document.getElementById("wishlist-pie-slice");
const wishlistStatPercentEl = document.getElementById("wishlist-stat-percent");
const wishlistStatCountriesEl = document.getElementById("wishlist-stat-countries");

const selectionCallout = document.getElementById("selection-callout");
const tabButtons = Array.from(document.querySelectorAll(".tab[data-view]"));

// Pagine Esplora & Profilo
const explorePage = document.getElementById("explore-page");
const exploreUserInput = document.getElementById("explore-user-input");
const exploreResultsList = document.getElementById("explore-results-list");
const friendRequestsSection = document.getElementById("friend-requests-section");
const friendRequestsList = document.getElementById("friend-requests-list");

const profilePage = document.getElementById("profile-page");
const profileHeroAvatarBtn = document.getElementById("profile-hero-avatar-btn");
const profileHeroUsername = document.getElementById("profile-hero-username");
const profileVisibilityBadge = document.getElementById("profile-visibility-badge");
const profileStatStates = document.getElementById("profile-stat-states");
const profileStatCities = document.getElementById("profile-stat-cities");
const profileStatWishlist = document.getElementById("profile-stat-wishlist");
const profileStatFriends = document.getElementById("profile-stat-friends");
const profileFriendActions = document.getElementById("profile-friend-actions");
const btnFriendshipAction = document.getElementById("btn-friendship-action");
const profileBioDisplay = document.getElementById("profile-bio-display");
const btnEditBio = document.getElementById("btn-edit-bio");
const profileBioForm = document.getElementById("profile-bio-form");
const profileBioInput = document.getElementById("profile-bio-input");
const btnCancelBio = document.getElementById("btn-cancel-bio");
const profileTop3List = document.getElementById("profile-top3-list");
const btnEditTop3 = document.getElementById("btn-edit-top3");
const profileTop3Form = document.getElementById("profile-top3-form");
const top3Slot1 = document.getElementById("top3-slot-1");
const top3Slot2 = document.getElementById("top3-slot-2");
const top3Slot3 = document.getElementById("top3-slot-3");
const btnCancelTop3 = document.getElementById("btn-cancel-top3");
const profileMapsLockedNotice = document.getElementById("profile-maps-locked-notice");
const profileOtherMapsBar = document.getElementById("profile-other-maps-bar");
const btnOtherMapCities = document.getElementById("btn-other-map-cities");
const btnOtherMapCountries = document.getElementById("btn-other-map-countries");
const btnOtherMapWishlist = document.getElementById("btn-other-map-wishlist");
const profileFeedList = document.getElementById("profile-feed-list");

// Pagina Account a Schermo Intero
const accountPage = document.getElementById("account-page");
const btnCloseAccountPage = document.getElementById("btn-close-account-page");
const accountAvatarPreview = document.getElementById("account-avatar-preview");
const avatarFileInput = document.getElementById("avatar-file-input");
const btnRemoveAvatar = document.getElementById("btn-remove-avatar");
const accountUsernameForm = document.getElementById("account-username-form");
const accountUsernameInput = document.getElementById("account-username-input");
const accountPublicToggle = document.getElementById("account-public-toggle");
const accountPrivacyStatus = document.getElementById("account-privacy-status");
const btnLockNotes = document.getElementById("btn-lock-notes");
const btnLockPeriod = document.getElementById("btn-lock-period");
const btnLockPhotos = document.getElementById("btn-lock-photos");
const accountEmailValue = document.getElementById("account-email-value");
const changePasswordForm = document.getElementById("change-password-form");
const currentPasswordInput = document.getElementById("current-password-input");
const newPasswordInput = document.getElementById("new-password-input");
const confirmPasswordInput = document.getElementById("confirm-password-input");
const btnSendResetEmail = document.getElementById("btn-send-reset-email");
const accountFeedback = document.getElementById("account-feedback");

// Composer Modal (+)
const composerModal = document.getElementById("composer-modal");
const btnCloseComposer = document.getElementById("btn-close-composer");
const btnCancelComposer = document.getElementById("btn-cancel-composer");
const composerForm = document.getElementById("composer-form");
const composerPlaceSelect = document.getElementById("composer-place-select");
const composerPeriodInput = document.getElementById("composer-period-input");
const composerPeriodLockBtn = document.getElementById("composer-period-lock-btn");
const composerNoteInput = document.getElementById("composer-note-input");
const composerNoteLockBtn = document.getElementById("composer-note-lock-btn");
const composerPhotosLockBtn = document.getElementById("composer-photos-lock-btn");
const composerPhotosGrid = document.getElementById("composer-photos-grid");
const composerPhotoInput = document.getElementById("composer-photo-input");

// Pagina Dettaglio Luogo
const placeDetailPage = document.getElementById("place-detail-page");
const btnDetailBack = document.getElementById("btn-detail-back");
const detailPageTitle = document.getElementById("detail-page-title");
const detailPageSubtitle = document.getElementById("detail-page-subtitle");
const detailPageForm = document.getElementById("detail-page-form");
const detailDateInput = document.getElementById("detail-date-input");
const detailDateLockBtn = document.getElementById("detail-date-lock-btn");
const detailNoteInput = document.getElementById("detail-note-input");
const detailNoteLockBtn = document.getElementById("detail-note-lock-btn");
const detailPhotosGrid = document.getElementById("detail-photos-grid");
const detailPhotoInput = document.getElementById("detail-photo-input");
const detailPhotoUploadLabel = document.getElementById("detail-photo-upload-label");
const detailPhotosLockBtn = document.getElementById("detail-photos-lock-btn");
const detailOwnerActions = document.getElementById("detail-owner-actions");
const btnDetailCancel = document.getElementById("btn-detail-cancel");
const detailFriendActions = document.getElementById("detail-friend-actions");
const btnDetailCopyVisited = document.getElementById("btn-detail-copy-visited");
const btnDetailCopyWishlist = document.getElementById("btn-detail-copy-wishlist");

// Cropper & Lightbox
const cropModal = document.getElementById("crop-modal");
const cropCanvas = document.getElementById("crop-canvas");
const cropZoomSlider = document.getElementById("crop-zoom-slider");
const btnCloseCrop = document.getElementById("btn-close-crop");
const btnCancelCrop = document.getElementById("btn-cancel-crop");
const btnConfirmCrop = document.getElementById("btn-confirm-crop");

const photoLightbox = document.getElementById("photo-lightbox");
const lightboxImg = document.getElementById("lightbox-img");
const btnCloseLightbox = document.getElementById("btn-close-lightbox");

// Testi Esplora richiesti
const exploreSubtitleEl = explorePage?.querySelector(".social-page-subtitle");
if (exploreSubtitleEl) {
  exploreSubtitleEl.textContent = "Cerca altri viaggiatori";
}
if (exploreUserInput) {
  exploreUserInput.placeholder = "Digita un username";
}

function isMobileViewport() {
  return window.innerWidth <= 768;
}

// Mappa Leaflet: niente + / - su telefono, base Esri senza API key e zoom fluido
const map = L.map("map", {
  worldCopyJump: true,
  zoomControl: !isMobileViewport(),
  zoomSnap: 0.5,
  zoomDelta: 0.5,
  wheelPxPerZoomLevel: 100
}).setView([41.9, 12.5], 4);

map.createPane("labelsPane");
map.getPane("labelsPane").style.zIndex = "620";
map.getPane("labelsPane").style.pointerEvents = "none";

L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}", {
  attribution: "Esri",
  maxZoom: 16
}).addTo(map);

L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Reference/MapServer/tile/{z}/{y}/{x}", {
  pane: "labelsPane",
  maxZoom: 16,
  opacity: 0.92
}).addTo(map);

let markersLayer = L.layerGroup().addTo(map);
let countriesGeoLayer = null;
let countriesGeoData = null;
let countriesRenderToken = 0;
let clickMarker = null;
let clickReverseAbort = null;

// Stato Applicazione
let isRegisterMode = false;
let currentUser = null;
let unsubscribePosts = null;
let unsubscribeUserProfile = null;
let unsubscribeFriendships = null;
let unsubscribeViewingUser = null;
let unsubscribeViewingPosts = null;
let unsubscribeViewingFriendships = null;

let isNewRegistrationPending = false;
let onboardingAvatarData = "";
let pendingCropTarget = null;

let myProfile = {
  username: "",
  profileName: "",
  usernameLower: "",
  isPublic: false,
  bio: "",
  avatarData: "",
  top3: [],
  rawTop3: [],
  contentLocks: {
    notesPrivate: false,
    periodPrivate: false,
    photosPrivate: false
  }
};

let myFriendsIds = new Set();
let incomingRequestsIds = new Set();
let outgoingRequestsIds = new Set();

let viewingUserId = null;
let viewingProfile = null;
let viewingPlaces = [];
let viewingPosts = [];
let viewingFriendsCount = 0;

let places = [];
let posts = [];
let currentView = "profile";
let activeCalloutPlaceId = null;
let activeDraftPlace = null;
let activeDetailPlaceId = null;
let activeDetailDraft = null;
let activePostMenuId = null;
let editingFeedEntry = null;
let editingFeedPhotos = [];
let searchTimeout = null;
let exploreTimeout = null;
let toastTimeout = null;
let mobileListExpanded = false;
const expandedGroups = new Set();

let newPlaceLocks = { periodPrivate: false, notePrivate: false };
let composerDraft = {
  periodPrivate: false,
  notePrivate: false,
  photosPrivate: false,
  photos: []
};

let cropImage = null;
let cropZoom = 1;
let cropOffsetX = 0;
let cropOffsetY = 0;
let isDraggingCrop = false;
let cropDragStartX = 0;
let cropDragStartY = 0;

function normalizePlaceItem(raw, fallbackIndex = 0) {
  const p = raw || {};
  const id = String(p.id || `place_${fallbackIndex}_${Date.now()}`);
  const latNum = typeof p.lat === "number" ? p.lat : parseFloat(p.lat);
  const lonNum = typeof p.lon === "number" ? p.lon : parseFloat(p.lon);

  const datePrivate = p.privacy?.datePrivate !== undefined
    ? Boolean(p.privacy.datePrivate)
    : (p.datePublic !== undefined ? !Boolean(p.datePublic) : false);

  const notePrivate = p.privacy?.notePrivate !== undefined
    ? Boolean(p.privacy.notePrivate)
    : (p.notesPublic !== undefined ? !Boolean(p.notesPublic) : false);

  const photosPrivate = p.privacy?.photosPrivate !== undefined
    ? Boolean(p.privacy.photosPrivate)
    : (p.photosPublic !== undefined ? !Boolean(p.photosPublic) : false);

  return {
    ...p,
    id,
    name: p.name || "",
    lat: Number.isNaN(latNum) ? undefined : latNum,
    lon: Number.isNaN(lonNum) ? undefined : lonNum,
    countryCode: (p.countryCode || "").toUpperCase(),
    countryName: p.countryName || "",
    status: p.status === "wishlist" ? "wishlist" : "visited",
    type: p.type === "stato" ? "stato" : "comune",
    date: p.date || "",
    notes: p.notes || "",
    photos: Array.isArray(p.photos) ? p.photos : [],
    privacy: { datePrivate, notePrivate, photosPrivate },
    createdAt: p.createdAt || Number(id) || 0,
    editedAt: p.editedAt || 0
  };
}

function normalizeTop3(rawTop3, placesList) {
  if (!Array.isArray(rawTop3)) return [];
  return rawTop3
    .map((entry) => {
      if (!entry) return null;
      if (typeof entry === "string") {
        const found = placesList.find((p) => String(p.id) === String(entry));
        if (found) {
          return { placeId: found.id, name: found.name, countryName: found.countryName || "" };
        }
        return null;
      }
      if (typeof entry === "object" && entry.name) {
        return {
          placeId: entry.placeId || entry.id || "",
          name: entry.name,
          countryName: entry.countryName || ""
        };
      }
      return null;
    })
    .filter(Boolean);
}

function extractProfileFromDoc(docSnap) {
  const d = docSnap.data() || {};
  const rawPlaces = Array.isArray(d.places) ? d.places : [];
  const normalizedPlaces = rawPlaces.map((item, idx) => normalizePlaceItem(item, idx));
  const avatar = d.avatarDataUrl || d.avatarData || "";

  let resolvedTop3 = normalizeTop3(d.top3, normalizedPlaces);
  if (Array.isArray(d.top3) && d.top3.length > 0 && typeof d.top3[0] === "object" && d.top3[0]?.name) {
    resolvedTop3 = normalizeTop3(d.top3, normalizedPlaces);
  }

  const profile = {
    username: d.username || "",
    profileName: d.profileName || "",
    usernameLower: (d.username || "").toLowerCase(),
    isPublic: Boolean(d.isPublic),
    bio: d.bio || "",
    avatarData: avatar,
    top3: resolvedTop3,
    rawTop3: Array.isArray(d.top3) ? d.top3 : [],
    contentLocks: {
      notesPrivate: d.contentLocks?.notesPrivate ?? false,
      periodPrivate: d.contentLocks?.periodPrivate ?? false,
      photosPrivate: d.contentLocks?.photosPrivate ?? false
    }
  };

  return { profile, places: normalizedPlaces };
}

async function savePlacesArrayToFirestore(nextPlaces) {
  if (!currentUser) return;
  const cleanPlaces = nextPlaces.map((p) => ({
    id: p.id,
    name: p.name,
    lat: typeof p.lat === "number" ? p.lat : 0,
    lon: typeof p.lon === "number" ? p.lon : 0,
    countryCode: p.countryCode || "",
    countryName: p.countryName || "",
    status: p.status === "wishlist" ? "wishlist" : "visited",
    type: p.type === "stato" ? "stato" : "comune",
    date: p.date || "",
    notes: p.notes || "",
    photos: Array.isArray(p.photos) ? p.photos : [],
    datePublic: !Boolean(p.privacy?.datePrivate),
    notesPublic: !Boolean(p.privacy?.notePrivate),
    photosPublic: !Boolean(p.privacy?.photosPrivate),
    privacy: {
      datePrivate: Boolean(p.privacy?.datePrivate),
      notePrivate: Boolean(p.privacy?.notePrivate),
      photosPrivate: Boolean(p.privacy?.photosPrivate)
    },
    createdAt: p.createdAt || Date.now(),
    editedAt: p.editedAt || 0
  }));

  await setDoc(doc(db, "users", currentUser.uid), {
    places: cleanPlaces,
    updatedAt: new Date().toISOString()
  }, { merge: true });
}

function deriveStatesFromPlaces(list, targetStatus) {
  const mapByCode = new Map();
  list
    .filter((p) => (targetStatus === "wishlist" ? p.status === "wishlist" : p.status !== "wishlist"))
    .forEach((p) => {
      const code = (p.countryCode || "").toUpperCase();
      const label = p.type === "stato" ? p.name : (p.countryName || p.name);
      const key = code || label.toUpperCase();
      if (!key) return;
      const existing = mapByCode.get(key);
      if (!existing || p.type === "stato") {
        mapByCode.set(key, {
          id: p.id,
          name: label,
          countryCode: code,
          countryName: label,
          lat: p.lat,
          lon: p.lon,
          date: p.date || "",
          notes: p.notes || "",
          photos: Array.isArray(p.photos) ? p.photos : [],
          privacy: p.privacy || { datePrivate: false, notePrivate: false, photosPrivate: false },
          status: p.status,
          type: "stato"
        });
      }
    });
  return Array.from(mapByCode.values()).sort((a, b) => a.name.localeCompare(b.name, "it"));
}

function isViewingOtherUser() {
  return Boolean(viewingUserId && currentUser && viewingUserId !== currentUser.uid);
}

function canViewOtherUserMaps() {
  if (!isViewingOtherUser()) return true;
  if (viewingProfile?.isPublic) return true;
  return myFriendsIds.has(viewingUserId);
}

function getEffectivePlaces() {
  return isViewingOtherUser() ? viewingPlaces : places;
}

function getEffectivePosts() {
  return isViewingOtherUser() ? viewingPosts : posts;
}

function getEffectiveProfile() {
  return isViewingOtherUser() && viewingProfile ? viewingProfile : myProfile;
}

function showToast(msg) {
  toastBanner.textContent = msg;
  toastBanner.classList.remove("hidden");
  clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => {
    toastBanner.classList.add("hidden");
  }, 2400);
}

function showAccountFeedback(msg, type = "error") {
  accountFeedback.textContent = msg;
  accountFeedback.className = `account-feedback is-${type}`;
}

function clearAccountFeedback() {
  accountFeedback.textContent = "";
  accountFeedback.className = "account-feedback hidden";
}

function getUserInitial(username, email) {
  const src = (username || email || "U").trim();
  return (src[0] || "U").toUpperCase();
}

function renderAvatarElement(el, avatarData, fallbackInitial) {
  if (!el) return;
  if (avatarData) {
    el.innerHTML = `<img src="${avatarData}" alt="Foto profilo" />`;
  } else {
    el.textContent = fallbackInitial || "U";
  }
}

function renderLockButton(btn, isPrivate) {
  if (!btn) return;
  btn.classList.toggle("is-private", Boolean(isPrivate));
  btn.classList.toggle("is-public", !isPrivate);
  btn.innerHTML = `${isPrivate ? LOCK_CLOSED_SVG : LOCK_OPEN_SVG}<span>${isPrivate ? "Privato" : "Pubblico"}</span>`;
}

function syncAvatars() {
  const initial = getUserInitial(myProfile.username, currentUser?.email);
  renderAvatarElement(desktopAvatarBtn, myProfile.avatarData, initial);
  renderAvatarElement(mobileAvatarBtn, myProfile.avatarData, initial);
  renderAvatarElement(accountAvatarPreview, myProfile.avatarData, initial);
  if (!isViewingOtherUser()) {
    renderAvatarElement(profileHeroAvatarBtn, myProfile.avatarData, initial);
  }
  if (btnRemoveAvatar) {
    btnRemoveAvatar.classList.toggle("hidden", !myProfile.avatarData);
  }
}

function syncAccountPageUI() {
  syncAvatars();
  accountUsernameInput.value = myProfile.username || "";
  accountPublicToggle.checked = Boolean(myProfile.isPublic);
  accountPrivacyStatus.textContent = myProfile.isPublic ? "Pubblico" : "Privato";

  const locks = myProfile.contentLocks || {
    notesPrivate: false,
    periodPrivate: false,
    photosPrivate: false
  };
  renderLockButton(btnLockNotes, locks.notesPrivate);
  renderLockButton(btnLockPeriod, locks.periodPrivate);
  renderLockButton(btnLockPhotos, locks.photosPrivate);

  accountEmailValue.textContent = currentUser?.email || "";
}

function openAccountPage() {
  closeMenus();
  clearAccountFeedback();
  syncAccountPageUI();
  accountPage.classList.remove("hidden");
}

function closeAccountPage() {
  accountPage.classList.add("hidden");
  if (currentView === "cities" || currentView === "countries" || currentView === "wishlist") {
    setTimeout(() => map.invalidateSize(), 60);
  }
}

// --- Onboarding Post-Registrazione ---
function resetOnboardingUI() {
  onboardingUsernameInput.value = "";
  const privateRadio = onboardingForm.querySelector('input[name="onboarding-visibility"][value="private"]');
  if (privateRadio) privateRadio.checked = true;
  onboardingAvatarData = "";
  renderAvatarElement(onboardingAvatarPreview, "", getUserInitial("", currentUser?.email));
  onboardingBioInput.value = "";
  onboardingError.textContent = "";
  onboardingError.classList.add("hidden");
}

function openOnboardingModal() {
  resetOnboardingUI();
  onboardingModal.classList.remove("hidden");
  setTimeout(() => onboardingUsernameInput.focus(), 50);
}

function closeOnboardingModal() {
  onboardingModal.classList.add("hidden");
}

btnOnboardingSkipAvatar.addEventListener("click", () => {
  onboardingAvatarData = "";
  renderAvatarElement(onboardingAvatarPreview, "", getUserInitial(onboardingUsernameInput.value, currentUser?.email));
});

btnOnboardingSkipOptional.addEventListener("click", async () => {
  onboardingAvatarData = "";
  onboardingBioInput.value = "";
  renderAvatarElement(onboardingAvatarPreview, "", getUserInitial(onboardingUsernameInput.value, currentUser?.email));
  await saveOnboarding({ skipOptional: true });
});

onboardingForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  await saveOnboarding({ skipOptional: false });
});

async function saveOnboarding({ skipOptional }) {
  if (!currentUser) return;
  const username = onboardingUsernameInput.value.trim();
  if (!username) {
    onboardingError.textContent = "Inserisci un nome utente per continuare.";
    onboardingError.classList.remove("hidden");
    onboardingUsernameInput.focus();
    return;
  }

  const checkedVis = onboardingForm.querySelector('input[name="onboarding-visibility"]:checked');
  const isPublic = checkedVis ? checkedVis.value === "public" : false;
  const bio = skipOptional ? "" : onboardingBioInput.value.trim();
  const avatarData = skipOptional ? "" : onboardingAvatarData;

  const updated = {
    username,
    usernameLower: username.toLowerCase(),
    isPublic,
    bio,
    avatarData,
    avatarDataUrl: avatarData,
    updatedAt: new Date().toISOString()
  };

  await setDoc(doc(db, "users", currentUser.uid), updated, { merge: true });
  await setDoc(doc(db, "usernames", username.toLowerCase()), {
    uid: currentUser.uid,
    username,
    updatedAt: new Date().toISOString()
  }, { merge: true });

  myProfile = { ...myProfile, ...updated };
  isNewRegistrationPending = false;
  closeOnboardingModal();
  syncAvatars();
  renderProfilePage();
  showToast("Profilo configurato");
}

// --- Ritaglio Foto Profilo ---
function openCropperWithFile(file, target) {
  if (!file) return;
  const reader = new FileReader();
  reader.onload = (ev) => {
    const img = new Image();
    img.onload = () => {
      cropImage = img;
      cropZoom = 1;
      cropOffsetX = 0;
      cropOffsetY = 0;
      cropZoomSlider.value = "1";
      pendingCropTarget = target;
      drawCropCanvas();
      cropModal.classList.remove("hidden");
    };
    img.src = String(ev.target?.result || "");
  };
  reader.readAsDataURL(file);
}

function drawCropCanvas() {
  const ctx = cropCanvas.getContext("2d");
  const size = cropCanvas.width;
  ctx.clearRect(0, 0, size, size);
  if (!cropImage) return;

  const baseScale = Math.max(size / cropImage.width, size / cropImage.height);
  const scale = baseScale * cropZoom;
  const drawW = cropImage.width * scale;
  const drawH = cropImage.height * scale;
  const x = (size - drawW) / 2 + cropOffsetX;
  const y = (size - drawH) / 2 + cropOffsetY;
  ctx.drawImage(cropImage, x, y, drawW, drawH);
}

cropCanvas.addEventListener("pointerdown", (e) => {
  isDraggingCrop = true;
  cropDragStartX = e.clientX - cropOffsetX;
  cropDragStartY = e.clientY - cropOffsetY;
  cropCanvas.setPointerCapture(e.pointerId);
});

cropCanvas.addEventListener("pointermove", (e) => {
  if (!isDraggingCrop) return;
  cropOffsetX = e.clientX - cropDragStartX;
  cropOffsetY = e.clientY - cropDragStartY;
  drawCropCanvas();
});

cropCanvas.addEventListener("pointerup", () => {
  isDraggingCrop = false;
});

cropZoomSlider.addEventListener("input", () => {
  cropZoom = parseFloat(cropZoomSlider.value) || 1;
  drawCropCanvas();
});

function closeCropModal() {
  cropModal.classList.add("hidden");
  cropImage = null;
  pendingCropTarget = null;
  avatarFileInput.value = "";
  onboardingAvatarInput.value = "";
}

btnCloseCrop.addEventListener("click", closeCropModal);
btnCancelCrop.addEventListener("click", closeCropModal);

btnConfirmCrop.addEventListener("click", async () => {
  if (!cropImage) return;
  const outCanvas = document.createElement("canvas");
  outCanvas.width = 240;
  outCanvas.height = 240;
  const octx = outCanvas.getContext("2d");

  const size = cropCanvas.width;
  const baseScale = Math.max(size / cropImage.width, size / cropImage.height);
  const scale = baseScale * cropZoom;
  const drawW = cropImage.width * scale;
  const drawH = cropImage.height * scale;
  const x = (size - drawW) / 2 + cropOffsetX;
  const y = (size - drawH) / 2 + cropOffsetY;

  const ratio = 240 / size;
  octx.drawImage(cropImage, x * ratio, y * ratio, drawW * ratio, drawH * ratio);
  const dataUrl = outCanvas.toDataURL("image/jpeg", 0.82);

  const target = pendingCropTarget;
  closeCropModal();

  if (target === "onboarding") {
    onboardingAvatarData = dataUrl;
    renderAvatarElement(onboardingAvatarPreview, dataUrl, getUserInitial(onboardingUsernameInput.value, currentUser?.email));
  } else if (target === "account" && currentUser) {
    myProfile.avatarData = dataUrl;
    syncAvatars();
    await setDoc(doc(db, "users", currentUser.uid), {
      avatarData: dataUrl,
      avatarDataUrl: dataUrl,
      updatedAt: new Date().toISOString()
    }, { merge: true });
    showToast("Foto profilo aggiornata");
  }
});

onboardingAvatarInput.addEventListener("change", (e) => {
  const file = e.target.files?.[0];
  if (file) openCropperWithFile(file, "onboarding");
});

avatarFileInput.addEventListener("change", (e) => {
  const file = e.target.files?.[0];
  if (file) openCropperWithFile(file, "account");
});

btnRemoveAvatar.addEventListener("click", async () => {
  if (!currentUser) return;
  myProfile.avatarData = "";
  syncAvatars();
  await setDoc(doc(db, "users", currentUser.uid), {
    avatarData: "",
    avatarDataUrl: "",
    updatedAt: new Date().toISOString()
  }, { merge: true });
  showToast("Foto profilo rimossa");
});

// --- Impostazioni Account ---
accountUsernameForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!currentUser) return;
  clearAccountFeedback();
  const username = accountUsernameInput.value.trim();
  if (!username) {
    showAccountFeedback("Inserisci un nome utente valido.");
    return;
  }
  await setDoc(doc(db, "users", currentUser.uid), {
    username,
    usernameLower: username.toLowerCase(),
    updatedAt: new Date().toISOString()
  }, { merge: true });
  await setDoc(doc(db, "usernames", username.toLowerCase()), {
    uid: currentUser.uid,
    username,
    updatedAt: new Date().toISOString()
  }, { merge: true });

  myProfile.username = username;
  myProfile.usernameLower = username.toLowerCase();
  syncAvatars();
  renderProfilePage();
  showAccountFeedback("Nome utente salvato.", "success");
});

accountPublicToggle.addEventListener("change", async () => {
  if (!currentUser) return;
  clearAccountFeedback();
  const isPublic = Boolean(accountPublicToggle.checked);
  accountPrivacyStatus.textContent = isPublic ? "Pubblico" : "Privato";
  myProfile.isPublic = isPublic;
  await setDoc(doc(db, "users", currentUser.uid), {
    isPublic,
    updatedAt: new Date().toISOString()
  }, { merge: true });
  renderProfilePage();
  showToast(isPublic ? "Profilo impostato come Pubblico" : "Profilo impostato come Privato");
});

async function toggleContentLock(key, btnEl) {
  if (!currentUser) return;
  clearAccountFeedback();
  const currentLocks = myProfile.contentLocks || {
    notesPrivate: false,
    periodPrivate: false,
    photosPrivate: false
  };
  const nextVal = !currentLocks[key];
  const nextLocks = { ...currentLocks, [key]: nextVal };
  myProfile.contentLocks = nextLocks;
  renderLockButton(btnEl, nextVal);
  await setDoc(doc(db, "users", currentUser.uid), {
    contentLocks: nextLocks,
    updatedAt: new Date().toISOString()
  }, { merge: true });
  showToast(nextVal ? "Impostato su Privato" : "Impostato su Pubblico");
}

btnLockNotes.addEventListener("click", () => toggleContentLock("notesPrivate", btnLockNotes));
btnLockPeriod.addEventListener("click", () => toggleContentLock("periodPrivate", btnLockPeriod));
btnLockPhotos.addEventListener("click", () => toggleContentLock("photosPrivate", btnLockPhotos));

changePasswordForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!currentUser || !currentUser.email) return;
  clearAccountFeedback();

  const currPass = currentPasswordInput.value;
  const newPass = newPasswordInput.value;
  const confPass = confirmPasswordInput.value;

  if (newPass.length < 6) {
    showAccountFeedback("La nuova password deve avere almeno 6 caratteri.");
    return;
  }
  if (newPass !== confPass) {
    showAccountFeedback("Le due nuove password non coincidono.");
    return;
  }

  try {
    const cred = EmailAuthProvider.credential(currentUser.email, currPass);
    await reauthenticateWithCredential(currentUser, cred);
    await updatePassword(currentUser, newPass);
    currentPasswordInput.value = "";
    newPasswordInput.value = "";
    confirmPasswordInput.value = "";
    showAccountFeedback("Password aggiornata con successo.", "success");
  } catch (err) {
    if (err?.code === "auth/wrong-password" || err?.code === "auth/invalid-credential") {
      showAccountFeedback("La password attuale non è corretta.");
    } else {
      showAccountFeedback("Impossibile aggiornare la password. Riprova.");
    }
  }
});

btnSendResetEmail.addEventListener("click", async () => {
  if (!currentUser?.email) return;
  clearAccountFeedback();
  try {
    await sendPasswordResetEmail(auth, currentUser.email);
    showAccountFeedback("Email di reset inviata a " + currentUser.email, "success");
  } catch {
    showAccountFeedback("Errore durante l'invio dell'email di reset.");
  }
});

// --- Auth & Lifecycle ---
function updateAuthUI() {
  authError.classList.add("hidden");
  if (isRegisterMode) {
    authSubtitle.textContent = "Crea il tuo account di viaggio";
    authSubmitBtn.textContent = "Registrati";
    authSwitchText.textContent = "Hai già un account?";
    authSwitchBtn.textContent = "Accedi";
    authPasswordInput.setAttribute("autocomplete", "new-password");
  } else {
    authSubtitle.textContent = "Accedi al tuo profilo di viaggio";
    authSubmitBtn.textContent = "Accedi";
    authSwitchText.textContent = "Non hai ancora un account?";
    authSwitchBtn.textContent = "Registrati";
    authPasswordInput.setAttribute("autocomplete", "current-password");
  }
}

authSwitchBtn.addEventListener("click", () => {
  isRegisterMode = !isRegisterMode;
  updateAuthUI();
});

authForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  authError.classList.add("hidden");
  const email = authEmailInput.value.trim();
  const password = authPasswordInput.value;

  if (!email || !password) {
    authError.textContent = "Inserisci email e password.";
    authError.classList.remove("hidden");
    return;
  }

  authSubmitBtn.disabled = true;
  try {
    if (isRegisterMode) {
      isNewRegistrationPending = true;
      await createUserWithEmailAndPassword(auth, email, password);
    } else {
      isNewRegistrationPending = false;
      await signInWithEmailAndPassword(auth, email, password);
    }
  } catch (err) {
    isNewRegistrationPending = false;
    let msg = "Errore di autenticazione.";
    const code = err?.code || "";
    if (code === "auth/email-already-in-use") msg = "Questa email è già registrata.";
    else if (code === "auth/invalid-email") msg = "Inserisci un'email valida.";
    else if (code === "auth/weak-password") msg = "La password deve avere almeno 6 caratteri.";
    else if (code === "auth/invalid-credential" || code === "auth/user-not-found" || code === "auth/wrong-password") {
      msg = "Email o password non corretti.";
    } else if (code === "auth/network-request-failed") {
      msg = "Errore di rete durante l'accesso.";
    }
    authError.textContent = msg;
    authError.classList.remove("hidden");
  } finally {
    authSubmitBtn.disabled = false;
  }
});

authForgotBtn?.addEventListener("click", async () => {
  authError.classList.add("hidden");
  const email = authEmailInput.value.trim();

  if (!email) {
    authError.textContent = "Inserisci la tua email per ricevere il link di recupero password.";
    authError.classList.remove("hidden");
    authEmailInput.focus();
    return;
  }

  authForgotBtn.disabled = true;
  try {
    await sendPasswordResetEmail(auth, email);
    authError.textContent = `Email di recupero inviata a ${email}. Controlla anche nella cartella spam.`;
    authError.classList.remove("hidden");
  } catch (err) {
    const code = err?.code || "";
    let msg = "Impossibile inviare l'email di recupero password.";
    if (code === "auth/invalid-email") msg = "Inserisci un'email valida.";
    else if (code === "auth/user-not-found") msg = "Nessun account trovato con questa email.";
    else if (code === "auth/network-request-failed") msg = "Errore di rete durante l'invio.";
    authError.textContent = msg;
    authError.classList.remove("hidden");
  } finally {
    authForgotBtn.disabled = false;
  }
});

async function handleLogout() {
  closeMenus();
  accountPage.classList.add("hidden");
  exitFriendMode(false);
  if (unsubscribePosts) unsubscribePosts();
  if (unsubscribeUserProfile) unsubscribeUserProfile();
  if (unsubscribeFriendships) unsubscribeFriendships();
  await signOut(auth);
}

btnLogoutMobile.addEventListener("click", handleLogout);
btnLogoutDesktop.addEventListener("click", handleLogout);

onAuthStateChanged(auth, async (user) => {
  currentUser = user;
  if (unsubscribePosts) { unsubscribePosts(); unsubscribePosts = null; }
  if (unsubscribeUserProfile) { unsubscribeUserProfile(); unsubscribeUserProfile = null; }
  if (unsubscribeFriendships) { unsubscribeFriendships(); unsubscribeFriendships = null; }

  if (!user) {
    authScreen.classList.remove("hidden");
    appShell.classList.add("hidden");
    closeOnboardingModal();
    return;
  }

  authScreen.classList.add("hidden");
  appShell.classList.remove("hidden");

  const userRef = doc(db, "users", user.uid);
  try {
    const snap = await getDoc(userRef);
    if (!snap.exists()) {
      const defaultUsername = (user.email || "viaggiatore").split("@")[0];
      await setDoc(userRef, {
        username: defaultUsername,
        usernameLower: defaultUsername.toLowerCase(),
        isPublic: false,
        bio: "",
        avatarData: "",
        avatarDataUrl: "",
        places: [],
        top3: [],
        updatedAt: new Date().toISOString()
      });
    }
  } catch {
    // Sincronizzato tramite onSnapshot
  }

  unsubscribeUserProfile = onSnapshot(userRef, (docSnap) => {
    if (!docSnap.exists()) return;
    const { profile, places: loadedPlaces } = extractProfileFromDoc(docSnap);
    myProfile = { ...myProfile, ...profile };
    places = loadedPlaces;
    syncAvatars();
    syncAccountPageUI();
    refreshAll();
  });

  unsubscribeFriendships = onSnapshot(collection(db, "friendships"), (snap) => {
    const nextFriends = new Set();
    const nextIncoming = new Set();
    const nextOutgoing = new Set();

    snap.forEach((d) => {
      const f = d.data();
      if (f.status === "accepted") {
        if (f.requesterId === user.uid) nextFriends.add(f.recipientId);
        if (f.recipientId === user.uid) nextFriends.add(f.requesterId);
      } else if (f.status === "pending") {
        if (f.recipientId === user.uid) nextIncoming.add(f.requesterId);
        if (f.requesterId === user.uid) nextOutgoing.add(f.recipientId);
      }
    });

    myFriendsIds = nextFriends;
    incomingRequestsIds = nextIncoming;
    outgoingRequestsIds = nextOutgoing;

    renderProfilePage();
    if (currentView === "explore") {
      renderExploreResults(exploreUserInput.value.trim());
    }
  });

  if (isNewRegistrationPending) {
    openOnboardingModal();
  }

  setView("profile");

  unsubscribePosts = onSnapshot(collection(db, "users", user.uid, "posts"), (snapshot) => {
    posts = snapshot.docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    renderProfilePage();
  });
});

// --- Menu & Navigazione ---
function closeMenus() {
  mobileDrawer.classList.add("hidden");
  desktopMenuDropdown.classList.add("hidden");
  btnMenuToggle?.setAttribute("aria-expanded", "false");
  btnExploreDrawerToggle?.setAttribute("aria-expanded", "false");
  btnDesktopMenuToggle?.setAttribute("aria-expanded", "false");
}

function openMobileDrawer(triggerBtn) {
  const isOpen = !mobileDrawer.classList.contains("hidden");
  closeMenus();
  if (!isOpen) {
    mobileDrawerUsername.textContent = myProfile.username || currentUser?.email || "";
    mobileDrawer.classList.remove("hidden");
    triggerBtn?.setAttribute("aria-expanded", "true");
  }
}

btnMenuToggle?.addEventListener("click", (e) => {
  e.stopPropagation();
  openMobileDrawer(btnMenuToggle);
});

btnExploreDrawerToggle?.addEventListener("click", (e) => {
  e.stopPropagation();
  openMobileDrawer(btnExploreDrawerToggle);
});

btnDesktopMenuToggle?.addEventListener("click", (e) => {
  e.stopPropagation();
  const isOpen = !desktopMenuDropdown.classList.contains("hidden");
  closeMenus();
  if (!isOpen) {
    desktopMenuDropdown.classList.remove("hidden");
    btnDesktopMenuToggle.setAttribute("aria-expanded", "true");
  }
});

mobileDrawer.addEventListener("click", (e) => {
  if (e.target === mobileDrawer) closeMenus();
});

document.addEventListener("click", (e) => {
  if (!desktopMenuDropdown.classList.contains("hidden") && !e.target.closest(".menu-anchor")) {
    desktopMenuDropdown.classList.add("hidden");
    btnDesktopMenuToggle?.setAttribute("aria-expanded", "false");
  }
  if (activePostMenuId && !e.target.closest(".feed-menu-wrap")) {
    activePostMenuId = null;
    renderProfilePage();
  }
});

btnAccountMobile.addEventListener("click", openAccountPage);
btnAccountDesktop.addEventListener("click", openAccountPage);
btnCloseAccountPage.addEventListener("click", closeAccountPage);

desktopAvatarBtn.addEventListener("click", () => {
  exitFriendMode(false);
  setView("profile");
});
mobileAvatarBtn.addEventListener("click", () => {
  closeMenus();
  exitFriendMode(false);
  setView("profile");
});
profileHeroAvatarBtn.addEventListener("click", () => {
  if (!isViewingOtherUser()) openAccountPage();
});

function setView(viewName, options = {}) {
  const preserveFriend = Boolean(options.preserveFriend);
  if (!preserveFriend && isViewingOtherUser() && viewName !== "profile") {
    exitFriendMode(false);
  }

  if (
    isViewingOtherUser() &&
    (viewName === "cities" || viewName === "countries" || viewName === "wishlist") &&
    !canViewOtherUserMaps()
  ) {
    showToast("Questo profilo è privato: solo gli amici possono vedere le mappe");
    setView("profile", { preserveFriend: true });
    return;
  }

  currentView = viewName;
  activePostMenuId = null;
  countriesRenderToken += 1;
  if (countriesGeoLayer) {
    map.removeLayer(countriesGeoLayer);
    countriesGeoLayer = null;
  }
  markersLayer.clearLayers();
  clearSelection();

  tabButtons.forEach((btn) => {
    const isOwnActive = !isViewingOtherUser() && btn.dataset.view === viewName;
    btn.classList.toggle("active", isOwnActive);
  });

  mapLayout.classList.add("hidden");
  explorePage.classList.add("hidden");
  profilePage.classList.add("hidden");

  if (viewName === "explore") {
    explorePage.classList.remove("hidden");
    renderExploreResults(exploreUserInput.value.trim());
    return;
  }

  if (viewName === "profile") {
    profilePage.classList.remove("hidden");
    renderProfilePage();
    return;
  }

  mapLayout.classList.remove("hidden");
  setTimeout(() => map.invalidateSize(), 80);
  renderSidebarList();
  renderStats();
  renderCountriesLayer();
}

tabButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    setView(btn.dataset.view);
  });
});

// --- Composer (+) Recensioni / Note e Foto ---
btnOpenPostModal?.addEventListener("click", () => {
  if (!currentUser) return;
  const locks = myProfile.contentLocks || { notesPrivate: false, periodPrivate: false, photosPrivate: false };
  composerDraft = {
    periodPrivate: Boolean(locks.periodPrivate),
    notePrivate: Boolean(locks.notesPrivate),
    photosPrivate: Boolean(locks.photosPrivate),
    photos: []
  };

  composerPlaceSelect.innerHTML = `<option value="">— Nessun luogo specifico —</option>`;
  places.forEach((p) => {
    const opt = document.createElement("option");
    opt.value = p.id;
    opt.textContent = p.countryName ? `${p.name} (${p.countryName})` : p.name;
    composerPlaceSelect.appendChild(opt);
  });

  composerPeriodInput.value = "";
  composerNoteInput.value = "";
  renderLockButton(composerPeriodLockBtn, composerDraft.periodPrivate);
  renderLockButton(composerNoteLockBtn, composerDraft.notePrivate);
  renderLockButton(composerPhotosLockBtn, composerDraft.photosPrivate);
  renderComposerPhotos();
  composerModal.classList.remove("hidden");
});

function closeComposerModal() {
  composerModal.classList.add("hidden");
  composerPhotoInput.value = "";
}

btnCloseComposer.addEventListener("click", closeComposerModal);
btnCancelComposer.addEventListener("click", closeComposerModal);

composerPeriodLockBtn.addEventListener("click", () => {
  composerDraft.periodPrivate = !composerDraft.periodPrivate;
  renderLockButton(composerPeriodLockBtn, composerDraft.periodPrivate);
});

composerNoteLockBtn.addEventListener("click", () => {
  composerDraft.notePrivate = !composerDraft.notePrivate;
  renderLockButton(composerNoteLockBtn, composerDraft.notePrivate);
});

composerPhotosLockBtn.addEventListener("click", () => {
  composerDraft.photosPrivate = !composerDraft.photosPrivate;
  renderLockButton(composerPhotosLockBtn, composerDraft.photosPrivate);
});

composerPhotoInput.addEventListener("change", async (e) => {
  const files = Array.from(e.target.files || []);
  for (const file of files) {
    const compressed = await compressImageFile(file);
    if (compressed) composerDraft.photos.push(compressed);
  }
  composerPhotoInput.value = "";
  renderComposerPhotos();
});

function renderComposerPhotos() {
  composerPhotosGrid.innerHTML = "";
  composerDraft.photos.forEach((src, idx) => {
    const thumb = document.createElement("div");
    thumb.className = "place-photo-thumb";
    const img = document.createElement("img");
    img.src = src;
    img.alt = "Anteprima foto";
    img.addEventListener("click", () => openLightbox(src));
    const rem = document.createElement("button");
    rem.type = "button";
    rem.className = "place-photo-remove";
    rem.textContent = "✕";
    rem.addEventListener("click", (e) => {
      e.stopPropagation();
      composerDraft.photos.splice(idx, 1);
      renderComposerPhotos();
    });
    thumb.appendChild(img);
    thumb.appendChild(rem);
    composerPhotosGrid.appendChild(thumb);
  });
}

composerForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!currentUser) return;

  const selectedPlace = places.find((p) => p.id === composerPlaceSelect.value);
  const period = composerPeriodInput.value.trim();
  const note = composerNoteInput.value.trim();

  if (!note && composerDraft.photos.length === 0) {
    showToast("Scrivi una nota o aggiungi almeno una foto");
    return;
  }

  const newRef = doc(collection(db, "users", currentUser.uid, "posts"));
  await setDoc(newRef, {
    placeId: selectedPlace?.id || "",
    placeName: selectedPlace?.name || "",
    countryName: selectedPlace?.countryName || "",
    period,
    note,
    photos: [...composerDraft.photos],
    privacy: {
      periodPrivate: Boolean(composerDraft.periodPrivate),
      notePrivate: Boolean(composerDraft.notePrivate),
      photosPrivate: Boolean(composerDraft.photosPrivate)
    },
    createdAt: Date.now(),
    editedAt: 0
  });

  closeComposerModal();
  showToast("Pubblicato");
});

// --- Esplora, Amicizie & Visita Profilo Altri Utenti ---
function friendshipDocId(uidA, uidB) {
  return [uidA, uidB].sort().join("_");
}

async function sendFriendRequest(targetUid) {
  if (!currentUser || targetUid === currentUser.uid) return;
  const docId = friendshipDocId(currentUser.uid, targetUid);
  await setDoc(doc(db, "friendships", docId), {
    requesterId: currentUser.uid,
    recipientId: targetUid,
    status: "pending",
    updatedAt: Date.now()
  });
  showToast("Richiesta di amicizia inviata");
}

async function acceptFriendRequest(requesterUid) {
  if (!currentUser) return;
  const docId = friendshipDocId(currentUser.uid, requesterUid);
  await setDoc(doc(db, "friendships", docId), {
    requesterId: requesterUid,
    recipientId: currentUser.uid,
    status: "accepted",
    updatedAt: Date.now()
  }, { merge: true });
  showToast("Siete ora amici");
}

async function removeOrCancelFriendship(otherUid) {
  if (!currentUser) return;
  const docId = friendshipDocId(currentUser.uid, otherUid);
  await deleteDoc(doc(db, "friendships", docId));
  showToast("Amicizia rimossa");
}

exploreUserInput.addEventListener("input", () => {
  clearTimeout(exploreTimeout);
  exploreTimeout = setTimeout(() => {
    renderExploreResults(exploreUserInput.value.trim());
  }, 200);
});

async function renderExploreResults(term) {
  if (!currentUser) return;
  const qLower = term.toLowerCase();
  const snap = await getDocs(query(collection(db, "users"), orderBy("usernameLower"), limit(50)));
  const allUsers = [];
  snap.forEach((d) => {
    if (d.id !== currentUser.uid) {
      const { profile, places: uPlaces } = extractProfileFromDoc(d);
      allUsers.push({ id: d.id, ...profile, places: uPlaces });
    }
  });

  const incomingList = allUsers.filter((u) => incomingRequestsIds.has(u.id));
  if (incomingList.length > 0) {
    friendRequestsSection.classList.remove("hidden");
    friendRequestsList.innerHTML = "";
    incomingList.forEach((u) => {
      const row = document.createElement("div");
      row.className = "user-result-row";
      row.innerHTML = `
        <div class="user-result-left">
          <div class="user-result-avatar">${escapeHtml(getUserInitial(u.username, ""))}</div>
          <div class="user-result-meta">
            <span class="user-result-name">@${escapeHtml(u.username || "utente")}</span>
          </div>
        </div>
      `;
      const avEl = row.querySelector(".user-result-avatar");
      renderAvatarElement(avEl, u.avatarData, getUserInitial(u.username, ""));

      const acts = document.createElement("div");
      acts.className = "user-result-actions";
      const accBtn = document.createElement("button");
      accBtn.type = "button";
      accBtn.className = "btn-primary";
      accBtn.textContent = "Accetta";
      accBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        acceptFriendRequest(u.id);
      });
      const decBtn = document.createElement("button");
      decBtn.type = "button";
      decBtn.className = "plain-action-btn";
      decBtn.textContent = "Rifiuta";
      decBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        removeOrCancelFriendship(u.id);
      });
      acts.appendChild(accBtn);
      acts.appendChild(decBtn);
      row.appendChild(acts);
      row.addEventListener("click", () => enterFriendMode(u.id, u));
      friendRequestsList.appendChild(row);
    });
  } else {
    friendRequestsSection.classList.add("hidden");
    friendRequestsList.innerHTML = "";
  }

  const filtered = allUsers.filter((u) => !qLower || (u.usernameLower || "").includes(qLower));
  exploreResultsList.innerHTML = "";

  if (filtered.length === 0) {
    const empty = document.createElement("div");
    empty.className = "user-result-row";
    empty.textContent = "Nessun utente trovato.";
    exploreResultsList.appendChild(empty);
    return;
  }

  filtered.forEach((u) => {
    const row = document.createElement("div");
    row.className = "user-result-row";

    const left = document.createElement("div");
    left.className = "user-result-left";

    const av = document.createElement("div");
    av.className = "user-result-avatar";
    renderAvatarElement(av, u.avatarData, getUserInitial(u.username, ""));

    const meta = document.createElement("div");
    meta.className = "user-result-meta";
    const nameEl = document.createElement("span");
    nameEl.className = "user-result-name";
    nameEl.textContent = `@${u.username || "utente"}`;
    const bioEl = document.createElement("span");
    bioEl.className = "user-result-bio";
    bioEl.textContent = u.bio || "";
    meta.appendChild(nameEl);
    if (u.bio) meta.appendChild(bioEl);

    left.appendChild(av);
    left.appendChild(meta);
    row.appendChild(left);

    row.addEventListener("click", () => enterFriendMode(u.id, u));
    exploreResultsList.appendChild(row);
  });
}

function enterFriendMode(targetUid, initialProfileData = null) {
  exitFriendMode(false);
  viewingUserId = targetUid;
  viewingProfile = initialProfileData || { username: "utente", isPublic: false, bio: "", avatarData: "", top3: [] };
  viewingPlaces = Array.isArray(initialProfileData?.places) ? initialProfileData.places : [];
  viewingPosts = [];
  viewingFriendsCount = 0;

  friendBanner.classList.remove("hidden");
  renderAvatarElement(friendBannerAvatar, viewingProfile.avatarData, getUserInitial(viewingProfile.username, ""));
  friendBannerLabel.textContent = `@${viewingProfile.username || "utente"}`;

  unsubscribeViewingUser = onSnapshot(doc(db, "users", targetUid), (snap) => {
    if (!snap.exists()) return;
    const { profile, places: uPlaces } = extractProfileFromDoc(snap);
    viewingProfile = { id: snap.id, ...profile };
    viewingPlaces = uPlaces;
    renderAvatarElement(friendBannerAvatar, viewingProfile.avatarData, getUserInitial(viewingProfile.username, ""));
    friendBannerLabel.textContent = `@${viewingProfile.username || "utente"}`;

    if (currentView === "cities" || currentView === "countries" || currentView === "wishlist") {
      if (!canViewOtherUserMaps()) {
        setView("profile", { preserveFriend: true });
      } else {
        refreshAll();
      }
    } else {
      renderProfilePage();
    }
  });

  unsubscribeViewingPosts = onSnapshot(collection(db, "users", targetUid, "posts"), (snap) => {
    viewingPosts = snap.docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    renderProfilePage();
  });

  unsubscribeViewingFriendships = onSnapshot(collection(db, "friendships"), (snap) => {
    let count = 0;
    snap.forEach((d) => {
      const f = d.data();
      if (f.status === "accepted" && (f.requesterId === targetUid || f.recipientId === targetUid)) {
        count += 1;
      }
    });
    viewingFriendsCount = count;
    renderProfilePage();
  });

  setView("profile", { preserveFriend: true });
}

function exitFriendMode(goToMyProfile = true) {
  if (unsubscribeViewingUser) { unsubscribeViewingUser(); unsubscribeViewingUser = null; }
  if (unsubscribeViewingPosts) { unsubscribeViewingPosts(); unsubscribeViewingPosts = null; }
  if (unsubscribeViewingFriendships) { unsubscribeViewingFriendships(); unsubscribeViewingFriendships = null; }

  viewingUserId = null;
  viewingProfile = null;
  viewingPlaces = [];
  viewingPosts = [];
  viewingFriendsCount = 0;
  friendBanner.classList.add("hidden");
  syncAvatars();

  if (goToMyProfile) {
    setView("profile");
  }
}

btnFriendExit.addEventListener("click", () => exitFriendMode(true));
btnFriendViewProfile.addEventListener("click", () => setView("profile", { preserveFriend: true }));

btnOtherMapCities.addEventListener("click", () => setView("cities", { preserveFriend: true }));
btnOtherMapCountries.addEventListener("click", () => setView("countries", { preserveFriend: true }));
btnOtherMapWishlist.addEventListener("click", () => setView("wishlist", { preserveFriend: true }));

btnFriendshipAction.addEventListener("click", async () => {
  if (!isViewingOtherUser()) return;
  if (myFriendsIds.has(viewingUserId)) {
    await removeOrCancelFriendship(viewingUserId);
  } else if (outgoingRequestsIds.has(viewingUserId)) {
    await removeOrCancelFriendship(viewingUserId);
  } else if (incomingRequestsIds.has(viewingUserId)) {
    await acceptFriendRequest(viewingUserId);
  } else {
    await sendFriendRequest(viewingUserId);
  }
});

// --- Timestamp relativo stile Instagram ---
function formatRelativeTime(createdAt) {
  if (!createdAt) return "";
  const ts = typeof createdAt === "number" ? createdAt : new Date(createdAt).getTime();
  if (Number.isNaN(ts) || ts <= 0) return "";

  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 10) return "adesso";
  if (diffSec < 60) return `${diffSec} sec`;

  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} min`;

  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `${diffHours} h`;

  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) return `${diffDays} g`;

  const diffWeeks = Math.floor(diffDays / 7);
  if (diffWeeks < 5) return `${diffWeeks} w`;

  return new Date(ts).toLocaleDateString("it-IT", {
    day: "numeric",
    month: "short",
    year: "numeric"
  });
}

// --- Pagina Profilo & Feed ---
function renderProfilePage() {
  const prof = getEffectiveProfile();
  const list = getEffectivePlaces();
  const feedItems = getEffectivePosts();
  const other = isViewingOtherUser();
  const mapsAllowed = canViewOtherUserMaps();

  renderAvatarElement(
    profileHeroAvatarBtn,
    prof.avatarData,
    getUserInitial(prof.username, other ? "" : currentUser?.email)
  );

  profileHeroUsername.textContent = `@${prof.username || "utente"}`;
  profileVisibilityBadge.textContent = prof.isPublic ? "Pubblico" : "Privato";
  profileVisibilityBadge.classList.toggle("is-public", Boolean(prof.isPublic));

  const visitedStates = deriveStatesFromPlaces(list, "visited").length;
  const visitedCities = list.filter((p) => p.status !== "wishlist").length;
  const wishlistCount = list.filter((p) => p.status === "wishlist").length;
  const friendsCount = other ? viewingFriendsCount : myFriendsIds.size;

  profileStatStates.textContent = String(visitedStates);
  profileStatCities.textContent = String(visitedCities);
  profileStatWishlist.textContent = String(wishlistCount);
  profileStatFriends.textContent = String(friendsCount);

  profileBioDisplay.textContent = prof.bio ? prof.bio : "Nessuna biografia inserita.";
  btnEditBio.classList.toggle("hidden", other);
  btnEditTop3.classList.toggle("hidden", other);

  profileFriendActions.classList.toggle("hidden", !other);
  if (other) {
    if (myFriendsIds.has(viewingUserId)) {
      btnFriendshipAction.textContent = "Amici";
      btnFriendshipAction.className = "btn-ghost";
    } else if (outgoingRequestsIds.has(viewingUserId)) {
      btnFriendshipAction.textContent = "Richiesta inviata";
      btnFriendshipAction.className = "btn-ghost";
    } else if (incomingRequestsIds.has(viewingUserId)) {
      btnFriendshipAction.textContent = "Accetta amicizia";
      btnFriendshipAction.className = "btn-primary";
    } else {
      btnFriendshipAction.textContent = "Aggiungi agli amici";
      btnFriendshipAction.className = "btn-primary";
    }
  }

  // La Top 3 è sempre visibile per tutti anche se il profilo è privato
  const top3 = normalizeTop3(prof.rawTop3 || prof.top3, list);
  profileTop3List.innerHTML = "";
  for (let i = 0; i < 3; i++) {
    const item = document.createElement("div");
    item.className = "top3-item";
    const rank = document.createElement("span");
    rank.className = "top3-rank";
    rank.textContent = String(i + 1);
    const info = document.createElement("div");
    const entry = top3[i];
    if (entry && entry.name) {
      info.innerHTML = `<div class="top3-place-name">${escapeHtml(entry.name)}</div><div class="top3-place-sub">${escapeHtml(entry.countryName || "")}</div>`;
    } else {
      info.innerHTML = `<div class="top3-place-name" style="color:#a1a1aa;font-weight:500;">Non impostato</div>`;
    }
    item.appendChild(rank);
    item.appendChild(info);
    profileTop3List.appendChild(item);
  }

  if (other) {
    profileOtherMapsBar.classList.toggle("hidden", !mapsAllowed);
    profileMapsLockedNotice.classList.toggle("hidden", mapsAllowed);
  } else {
    profileOtherMapsBar.classList.add("hidden");
    profileMapsLockedNotice.classList.add("hidden");
  }

  renderProfileFeed(feedItems, list, other, mapsAllowed);
}

function renderProfileFeed(feedItems, list, other, mapsAllowed) {
  profileFeedList.innerHTML = "";
  const combined = [];

  if (!other) {
    feedItems.forEach((post) => combined.push(post));
    places.forEach((p) => {
      if (p.notes || (Array.isArray(p.photos) && p.photos.length > 0)) {
        combined.push({
          id: `place_${p.id}`,
          placeId: p.id,
          placeName: p.name,
          countryName: p.countryName || "",
          period: p.date || "",
          note: p.notes || "",
          photos: Array.isArray(p.photos) ? p.photos : [],
          privacy: p.privacy || { periodPrivate: false, notePrivate: false, photosPrivate: false },
          createdAt: p.createdAt || 0,
          editedAt: p.editedAt || 0,
          fromPlace: true
        });
      }
    });
  } else {
    feedItems.forEach((post) => combined.push(post));
    if (mapsAllowed) {
      list.forEach((p) => {
        if (p.notes || (Array.isArray(p.photos) && p.photos.length > 0)) {
          combined.push({
            id: `place_${p.id}`,
            placeId: p.id,
            placeName: p.name,
            countryName: p.countryName || "",
            period: p.date || "",
            note: p.notes || "",
            photos: Array.isArray(p.photos) ? p.photos : [],
            privacy: p.privacy || { periodPrivate: false, notePrivate: false, photosPrivate: false },
            createdAt: p.createdAt || 0,
            editedAt: p.editedAt || 0,
            fromPlace: true
          });
        }
      });
    }
  }

  combined.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));

  if (combined.length === 0) {
    const empty = document.createElement("p");
    empty.className = "profile-bio-text";
    empty.style.color = "#71717a";
    empty.textContent = "Nessun contenuto pubblicato.";
    profileFeedList.appendChild(empty);
    return;
  }

  combined.forEach((entry) => {
    const priv = entry.privacy || { periodPrivate: false, notePrivate: false, photosPrivate: false };
    const showPeriod = entry.period && (!other || !priv.periodPrivate);
    const showNote = entry.note && (!other || !priv.notePrivate);
    const showPhotos = Array.isArray(entry.photos) && entry.photos.length > 0 && (!other || !priv.photosPrivate);

    if (other && !showPeriod && !showNote && !showPhotos) return;

    const card = document.createElement("article");
    card.className = "feed-entry";

    const head = document.createElement("div");
    head.className = "feed-entry-head";

    const placeTitle = document.createElement("span");
    placeTitle.className = "feed-entry-place";
    placeTitle.textContent = entry.placeName
      ? `${entry.placeName}${entry.countryName ? ` · ${entry.countryName}` : ""}`
      : "Viaggio";
    head.appendChild(placeTitle);

    const metaRight = document.createElement("div");
    metaRight.className = "feed-entry-meta";

    if (showPeriod) {
      const per = document.createElement("span");
      per.className = "feed-entry-period";
      per.textContent = entry.period;
      metaRight.appendChild(per);
    }

    const relTime = formatRelativeTime(entry.createdAt);
    if (relTime) {
      const timeEl = document.createElement("span");
      timeEl.className = "feed-entry-time";
      timeEl.textContent = relTime;
      metaRight.appendChild(timeEl);
    }

    if (entry.editedAt && entry.editedAt > 0) {
      const edEl = document.createElement("span");
      edEl.className = "feed-entry-edited";
      edEl.textContent = "Modificato";
      metaRight.appendChild(edEl);
    }

    if (!other && currentUser) {
      const menuWrap = document.createElement("div");
      menuWrap.className = "feed-menu-wrap";

      const dotsBtn = document.createElement("button");
      dotsBtn.type = "button";
      dotsBtn.className = "feed-dots-btn";
      dotsBtn.textContent = "•••";
      dotsBtn.title = "Opzioni post";
      dotsBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        activePostMenuId = activePostMenuId === entry.id ? null : entry.id;
        renderProfilePage();
      });

      const dropdown = document.createElement("div");
      dropdown.className = `feed-menu-dropdown ${activePostMenuId === entry.id ? "" : "hidden"}`;

      const editBtn = document.createElement("button");
      editBtn.type = "button";
      editBtn.className = "feed-menu-item";
      editBtn.textContent = "Modifica post";
      editBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        activePostMenuId = null;
        openFeedEditModal(entry);
      });

      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "feed-menu-item is-danger";
      delBtn.textContent = "Elimina";
      delBtn.addEventListener("click", async (e) => {
        e.stopPropagation();
        activePostMenuId = null;
        await deleteFeedEntry(entry);
      });

      dropdown.appendChild(editBtn);
      dropdown.appendChild(delBtn);
      menuWrap.appendChild(dotsBtn);
      menuWrap.appendChild(dropdown);
      metaRight.appendChild(menuWrap);
    }

    if (metaRight.children.length > 0) {
      head.appendChild(metaRight);
    }
    card.appendChild(head);

    if (showNote) {
      const noteEl = document.createElement("p");
      noteEl.className = "feed-entry-note";
      noteEl.textContent = entry.note;
      card.appendChild(noteEl);
    }

    if (showPhotos) {
      const grid = document.createElement("div");
      grid.className = "place-photos-grid";
      entry.photos.forEach((src) => {
        const thumb = document.createElement("div");
        thumb.className = "place-photo-thumb";
        const img = document.createElement("img");
        img.src = src;
        img.alt = entry.placeName || "Foto viaggio";
        img.addEventListener("click", () => openLightbox(src));
        thumb.appendChild(img);
        grid.appendChild(thumb);
      });
      card.appendChild(grid);
    }

    if (!other && currentUser && editingFeedEntry?.id === entry.id) {
      card.appendChild(buildInlineFeedEditor(entry));
    }

    profileFeedList.appendChild(card);
  });
}

function openFeedEditModal(entry) {
  editingFeedEntry = {
    ...entry,
    period: entry.period || "",
    note: entry.note || "",
    privacy: {
      periodPrivate: Boolean(entry.privacy?.periodPrivate),
      notePrivate: Boolean(entry.privacy?.notePrivate),
      photosPrivate: Boolean(entry.privacy?.photosPrivate)
    }
  };
  editingFeedPhotos = Array.isArray(entry.photos) ? [...entry.photos] : [];
  renderProfilePage();
}

function buildInlineFeedEditor(entry) {
  const box = document.createElement("div");
  box.className = "feed-inline-editor";

  const perHdr = document.createElement("div");
  perHdr.className = "privacy-field-header";
  perHdr.innerHTML = `<span class="callout-label">Periodo</span>`;
  const perLock = document.createElement("button");
  perLock.type = "button";
  perLock.className = "lock-toggle-btn";
  renderLockButton(perLock, editingFeedEntry.privacy.periodPrivate);
  perLock.addEventListener("click", () => {
    editingFeedEntry.privacy.periodPrivate = !editingFeedEntry.privacy.periodPrivate;
    renderLockButton(perLock, editingFeedEntry.privacy.periodPrivate);
  });
  perHdr.appendChild(perLock);

  const perInp = document.createElement("input");
  perInp.type = "text";
  perInp.className = "callout-input";
  perInp.value = editingFeedEntry.period;
  perInp.placeholder = "Es. Estate 2025...";
  perInp.addEventListener("input", () => { editingFeedEntry.period = perInp.value; });

  const noteHdr = document.createElement("div");
  noteHdr.className = "privacy-field-header";
  noteHdr.innerHTML = `<span class="callout-label">Nota / Recensione</span>`;
  const noteLock = document.createElement("button");
  noteLock.type = "button";
  noteLock.className = "lock-toggle-btn";
  renderLockButton(noteLock, editingFeedEntry.privacy.notePrivate);
  noteLock.addEventListener("click", () => {
    editingFeedEntry.privacy.notePrivate = !editingFeedEntry.privacy.notePrivate;
    renderLockButton(noteLock, editingFeedEntry.privacy.notePrivate);
  });
  noteHdr.appendChild(noteLock);

  const noteArea = document.createElement("textarea");
  noteArea.className = "callout-textarea";
  noteArea.rows = 3;
  noteArea.value = editingFeedEntry.note;
  noteArea.placeholder = "Scrivi o modifica la nota...";
  noteArea.addEventListener("input", () => { editingFeedEntry.note = noteArea.value; });

  const photoHdr = document.createElement("div");
  photoHdr.className = "privacy-field-header";
  photoHdr.innerHTML = `<span class="callout-label">Foto</span>`;
  const photoLock = document.createElement("button");
  photoLock.type = "button";
  photoLock.className = "lock-toggle-btn";
  renderLockButton(photoLock, editingFeedEntry.privacy.photosPrivate);
  photoLock.addEventListener("click", () => {
    editingFeedEntry.privacy.photosPrivate = !editingFeedEntry.privacy.photosPrivate;
    renderLockButton(photoLock, editingFeedEntry.privacy.photosPrivate);
  });
  photoHdr.appendChild(photoLock);

  const photoGrid = document.createElement("div");
  photoGrid.className = "place-photos-grid";
  const redrawPhotos = () => {
    photoGrid.innerHTML = "";
    editingFeedPhotos.forEach((src, i) => {
      const th = document.createElement("div");
      th.className = "place-photo-thumb";
      const im = document.createElement("img");
      im.src = src;
      im.alt = "Foto";
      const rm = document.createElement("button");
      rm.type = "button";
      rm.className = "place-photo-remove";
      rm.textContent = "✕";
      rm.addEventListener("click", (ev) => {
        ev.stopPropagation();
        editingFeedPhotos.splice(i, 1);
        redrawPhotos();
      });
      th.appendChild(im);
      th.appendChild(rm);
      photoGrid.appendChild(th);
    });
  };
  redrawPhotos();

  const fileInp = document.createElement("input");
  fileInp.type = "file";
  fileInp.accept = "image/*";
  fileInp.multiple = true;
  fileInp.addEventListener("change", async (ev) => {
    const files = Array.from(ev.target.files || []);
    for (const f of files) {
      const comp = await compressImageFile(f);
      if (comp) editingFeedPhotos.push(comp);
    }
    fileInp.value = "";
    redrawPhotos();
  });

  const actions = document.createElement("div");
  actions.className = "callout-actions";

  const cancelBtn = document.createElement("button");
  cancelBtn.type = "button";
  cancelBtn.className = "plain-action-btn";
  cancelBtn.textContent = "Annulla";
  cancelBtn.addEventListener("click", () => {
    editingFeedEntry = null;
    editingFeedPhotos = [];
    renderProfilePage();
  });

  const saveBtn = document.createElement("button");
  saveBtn.type = "button";
  saveBtn.className = "callout-save is-pink";
  saveBtn.textContent = "Salva modifiche";
  saveBtn.addEventListener("click", async () => {
    await saveEditedFeedEntry(entry, {
      period: editingFeedEntry.period.trim(),
      note: editingFeedEntry.note.trim(),
      photos: [...editingFeedPhotos],
      privacy: { ...editingFeedEntry.privacy }
    });
  });

  actions.appendChild(cancelBtn);
  actions.appendChild(saveBtn);

  box.appendChild(perHdr);
  box.appendChild(perInp);
  box.appendChild(noteHdr);
  box.appendChild(noteArea);
  box.appendChild(photoHdr);
  box.appendChild(photoGrid);
  box.appendChild(fileInp);
  box.appendChild(actions);

  return box;
}

async function saveEditedFeedEntry(originalEntry, updatedFields) {
  if (!currentUser) return;
  const nowTs = Date.now();

  if (originalEntry.fromPlace && originalEntry.placeId) {
    const nextPlaces = places.map((pl) => {
      if (pl.id !== originalEntry.placeId) return pl;
      return {
        ...pl,
        date: updatedFields.period,
        notes: updatedFields.note,
        photos: updatedFields.photos,
        privacy: updatedFields.privacy,
        editedAt: nowTs
      };
    });
    await savePlacesArrayToFirestore(nextPlaces);
  } else {
    if (!updatedFields.note && updatedFields.photos.length === 0) {
      await deleteDoc(doc(db, "users", currentUser.uid, "posts", originalEntry.id));
    } else {
      await setDoc(doc(db, "users", currentUser.uid, "posts", originalEntry.id), {
        period: updatedFields.period,
        note: updatedFields.note,
        photos: updatedFields.photos,
        privacy: updatedFields.privacy,
        editedAt: nowTs
      }, { merge: true });
    }
  }

  editingFeedEntry = null;
  editingFeedPhotos = [];
  showToast("Post aggiornato");
}

async function deleteFeedEntry(entry) {
  if (!currentUser) return;
  if (entry.fromPlace && entry.placeId) {
    const nextPlaces = places.map((pl) => {
      if (pl.id !== entry.placeId) return pl;
      return {
        ...pl,
        notes: "",
        photos: [],
        editedAt: 0
      };
    });
    await savePlacesArrayToFirestore(nextPlaces);
  } else {
    await deleteDoc(doc(db, "users", currentUser.uid, "posts", entry.id));
  }
  showToast("Post eliminato");
}

btnEditBio.addEventListener("click", () => {
  profileBioInput.value = myProfile.bio || "";
  profileBioDisplay.classList.add("hidden");
  btnEditBio.classList.add("hidden");
  profileBioForm.classList.remove("hidden");
});

btnCancelBio.addEventListener("click", () => {
  profileBioForm.classList.add("hidden");
  profileBioDisplay.classList.remove("hidden");
  btnEditBio.classList.remove("hidden");
});

profileBioForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!currentUser) return;
  const bio = profileBioInput.value.trim();
  await setDoc(doc(db, "users", currentUser.uid), { bio, updatedAt: new Date().toISOString() }, { merge: true });
  myProfile.bio = bio;
  profileBioForm.classList.add("hidden");
  profileBioDisplay.classList.remove("hidden");
  btnEditBio.classList.remove("hidden");
  renderProfilePage();
  showToast("Biografia salvata");
});

btnEditTop3.addEventListener("click", () => {
  const candidates = places.filter((p) => p.status !== "wishlist");
  const currentTop = normalizeTop3(myProfile.rawTop3 || myProfile.top3, places);
  const slots = [top3Slot1, top3Slot2, top3Slot3];
  slots.forEach((sel, idx) => {
    sel.innerHTML = `<option value="">— Seleziona luogo —</option>`;
    candidates.forEach((p) => {
      const opt = document.createElement("option");
      opt.value = p.id;
      opt.textContent = p.countryName ? `${p.name} (${p.countryName})` : p.name;
      if (currentTop[idx]?.placeId === p.id) opt.selected = true;
      sel.appendChild(opt);
    });
  });
  profileTop3List.classList.add("hidden");
  btnEditTop3.classList.add("hidden");
  profileTop3Form.classList.remove("hidden");
});

btnCancelTop3.addEventListener("click", () => {
  profileTop3Form.classList.add("hidden");
  profileTop3List.classList.remove("hidden");
  btnEditTop3.classList.remove("hidden");
});

profileTop3Form.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!currentUser) return;
  const chosenIds = [top3Slot1.value, top3Slot2.value, top3Slot3.value].filter(Boolean);
  const fullTop3Entries = chosenIds
    .map((id) => places.find((p) => p.id === id))
    .filter(Boolean)
    .map((p) => ({
      placeId: p.id,
      name: p.name,
      countryName: p.countryName || ""
    }));

  await setDoc(doc(db, "users", currentUser.uid), {
    top3: fullTop3Entries,
    updatedAt: new Date().toISOString()
  }, { merge: true });
  myProfile.rawTop3 = fullTop3Entries;
  myProfile.top3 = fullTop3Entries;
  profileTop3Form.classList.add("hidden");
  profileTop3List.classList.remove("hidden");
  btnEditTop3.classList.remove("hidden");
  renderProfilePage();
  showToast("Top 3 salvata");
});

// --- Ricerca Luoghi ---
async function handleSearchQuery(term, resultsEl) {
  const q = term.trim();
  if (q.length < 2) {
    resultsEl.innerHTML = "";
    resultsEl.classList.add("hidden");
    return;
  }

  try {
    const url = `https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&limit=6&accept-language=it&q=${encodeURIComponent(q)}`;
    const res = await fetch(url);
    const data = await res.json();
    resultsEl.innerHTML = "";
    if (!Array.isArray(data) || data.length === 0) {
      resultsEl.classList.add("hidden");
      return;
    }

    data.forEach((item) => {
      const li = document.createElement("li");
      const namePart = item.name || item.display_name.split(",")[0];
      const countryCode = (item.address?.country_code || "").toUpperCase();
      const countryName = item.address?.country || "";
      const isCountry = item.addresstype === "country" || (item.type === "administrative" && !item.address?.city && !item.address?.town && !item.address?.village);

      const textSpan = document.createElement("span");
      textSpan.className = "search-item-text";
      textSpan.textContent = item.display_name;
      li.appendChild(textSpan);

      const existing = places.find((p) => p.name.toLowerCase() === namePart.toLowerCase());
      if (existing) {
        const badge = document.createElement("span");
        badge.className = `search-saved-badge ${existing.status === "wishlist" ? "wishlist-badge" : ""}`;
        badge.textContent = existing.status === "wishlist" ? "Wishlist" : "Visitato";
        li.appendChild(badge);
      }

      li.addEventListener("click", () => {
        resultsEl.classList.add("hidden");
        selectSearchResult({
          name: namePart,
          lat: parseFloat(item.lat),
          lon: parseFloat(item.lon),
          countryCode,
          countryName,
          type: isCountry ? "stato" : "comune"
        });
      });

      resultsEl.appendChild(li);
    });

    resultsEl.classList.remove("hidden");
  } catch {
    resultsEl.classList.add("hidden");
  }
}

searchInput?.addEventListener("input", () => {
  clearTimeout(searchTimeout);
  searchTimeout = setTimeout(() => handleSearchQuery(searchInput.value, searchResults), 250);
});

mobileSearchInput?.addEventListener("input", () => {
  clearTimeout(searchTimeout);
  searchTimeout = setTimeout(() => handleSearchQuery(mobileSearchInput.value, mobileSearchResults), 250);
});

placeDateLockBtn?.addEventListener("click", () => {
  newPlaceLocks.periodPrivate = !newPlaceLocks.periodPrivate;
  renderLockButton(placeDateLockBtn, newPlaceLocks.periodPrivate);
});

placeNoteLockBtn?.addEventListener("click", () => {
  newPlaceLocks.notePrivate = !newPlaceLocks.notePrivate;
  renderLockButton(placeNoteLockBtn, newPlaceLocks.notePrivate);
});

function selectSearchResult(res) {
  if (isViewingOtherUser()) return;
  if (currentView !== "cities" && currentView !== "countries" && currentView !== "wishlist") {
    setView("cities");
  }

  const locks = myProfile.contentLocks || { notesPrivate: false, periodPrivate: false, photosPrivate: false };
  newPlaceLocks = {
    periodPrivate: Boolean(locks.periodPrivate),
    notePrivate: Boolean(locks.notesPrivate)
  };
  renderLockButton(placeDateLockBtn, newPlaceLocks.periodPrivate);
  renderLockButton(placeNoteLockBtn, newPlaceLocks.notePrivate);

  selectedNameEl.textContent = res.name;
  placeLatInput.value = String(res.lat);
  placeLonInput.value = String(res.lon);
  placeCountryCodeInput.value = res.countryCode || "";
  placeCountryNameInput.value = res.countryName || "";
  placeStatusInput.value = currentView === "wishlist" ? "wishlist" : "visited";
  placeTypeInput.value = currentView === "countries" || res.type === "stato" ? "stato" : "comune";
  placeDateInput.value = "";
  placeNotesInput.value = "";
  placeForm.classList.remove("hidden");

  placeClickMarkerOnly(res.lat, res.lon);
  map.setView([res.lat, res.lon], res.type === "stato" ? 4 : 10);
}

btnCancel?.addEventListener("click", () => {
  placeForm.classList.add("hidden");
});

placeForm?.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!currentUser || isViewingOtherUser()) return;

  const name = selectedNameEl.textContent.trim();
  const lat = parseFloat(placeLatInput.value);
  const lon = parseFloat(placeLonInput.value);
  if (!name || Number.isNaN(lat) || Number.isNaN(lon)) return;

  const locks = myProfile.contentLocks || { notesPrivate: false, periodPrivate: false, photosPrivate: false };
  const status = placeStatusInput.value;
  const type = placeTypeInput.value;

  const newItem = normalizePlaceItem({
    id: String(Date.now()),
    name,
    lat,
    lon,
    countryCode: placeCountryCodeInput.value || "",
    countryName: placeCountryNameInput.value || "",
    status,
    type,
    date: placeDateInput.value.trim(),
    notes: placeNotesInput.value.trim(),
    photos: [],
    privacy: {
      datePrivate: Boolean(newPlaceLocks.periodPrivate),
      notePrivate: Boolean(newPlaceLocks.notePrivate),
      photosPrivate: Boolean(locks.photosPrivate)
    },
    createdAt: Date.now()
  });

  const nextPlaces = [...places, newItem];
  await savePlacesArrayToFirestore(nextPlaces);
  placeForm.classList.add("hidden");
  searchInput.value = "";
  mobileSearchInput.value = "";
  showToast(`${name} salvato`);
});

// --- Statistiche & Percentuali ---
function renderStats() {
  const list = getEffectivePlaces();
  const visitedStates = deriveStatesFromPlaces(list, "visited");
  const wishlistStates = deriveStatesFromPlaces(list, "wishlist");
  const visitedItemsCount = list.filter((p) => p.status !== "wishlist").length;
  const wishlistItemsCount = list.filter((p) => p.status === "wishlist").length;

  const visitedPct = ((visitedStates.length / TOTAL_COUNTRIES) * 100).toFixed(1);
  const wishlistPct = ((wishlistStates.length / TOTAL_COUNTRIES) * 100).toFixed(1);

  statPercentEl.textContent = `${visitedPct}%`;
  wishlistStatPercentEl.textContent = `${wishlistPct}%`;

  const visitedDash = (visitedStates.length / TOTAL_COUNTRIES) * PIE_CIRCUMFERENCE;
  const wishlistDash = (wishlistStates.length / TOTAL_COUNTRIES) * PIE_CIRCUMFERENCE;

  pieSliceEl.setAttribute("stroke-dasharray", `${visitedDash} ${PIE_CIRCUMFERENCE}`);
  wishlistPieSliceEl.setAttribute("stroke-dasharray", `${wishlistDash} ${PIE_CIRCUMFERENCE}`);

  const isCountriesTab = currentView === "countries";
  const isWishlistTab = currentView === "wishlist";

  statCountriesEl.textContent = `${visitedStates.length} / ${TOTAL_COUNTRIES} Stati`;
  wishlistStatCountriesEl.classList.remove("hidden");
  wishlistStatCountriesEl.textContent = `${wishlistStates.length} / ${TOTAL_COUNTRIES} Stati`;

  if (isWishlistTab) {
    pieSliceEl.style.stroke = "#9ca3af";
    statPercentEl.style.color = "#6b7280";
    statCountriesEl.style.color = "#6b7280";

    wishlistPieSliceEl.style.stroke = "#10b981";
    wishlistStatPercentEl.style.color = "#047857";
    wishlistStatCountriesEl.style.color = "#047857";

    statPlacesEl.textContent = `${wishlistItemsCount} luoghi in wishlist`;
    visitedPieBoxEl.classList.add("is-inactive");
    wishlistPieBoxEl.classList.remove("is-inactive");
  } else {
    if (isCountriesTab) {
      pieSliceEl.style.stroke = "#f97316";
      statPercentEl.style.color = "#c2410c";
      statCountriesEl.style.color = "#c2410c";
      statPlacesEl.textContent = `${visitedStates.length} stati visitati`;
    } else {
      pieSliceEl.style.stroke = "#e11d8a";
      statPercentEl.style.color = "#e11d8a";
      statCountriesEl.style.color = "#be185d";
      statPlacesEl.textContent = `${visitedItemsCount} città visitate`;
    }

    wishlistPieSliceEl.style.stroke = "#9ca3af";
    wishlistStatPercentEl.style.color = "#6b7280";
    wishlistStatCountriesEl.style.color = "#6b7280";

    visitedPieBoxEl.classList.remove("is-inactive");
    wishlistPieBoxEl.classList.add("is-inactive");
  }
}

function guessCountryCodeFromName(countryName) {
  const clean = (countryName || "").trim().toLowerCase();
  const mapCodes = {
    "italia": "IT", "italy": "IT",
    "francia": "FR", "france": "FR",
    "spagna": "ES", "spain": "ES",
    "germania": "DE", "germany": "DE",
    "regno unito": "GB", "united kingdom": "GB",
    "portogallo": "PT", "portugal": "PT",
    "svizzera": "CH", "switzerland": "CH",
    "austria": "AT",
    "grecia": "GR", "greece": "GR",
    "marocco": "MA", "morocco": "MA",
    "stati uniti": "US", "united states": "US",
    "giappone": "JP", "japan": "JP",
    "madagascar": "MG"
  };
  return mapCodes[clean] || "";
}

// --- Lista Laterale pulita, senza riquadri e senza date esposte ---
listToggleBtn?.addEventListener("click", () => {
  if (!isMobileViewport()) return;
  mobileListExpanded = !mobileListExpanded;
  listCollapsibleBody.classList.toggle("is-collapsed", !mobileListExpanded);
  listDropdownChevron.classList.toggle("is-open", mobileListExpanded);
  listToggleBtn.setAttribute("aria-expanded", String(mobileListExpanded));
});

function renderSidebarList() {
  const list = getEffectivePlaces();
  placesListEl.innerHTML = "";

  if (isMobileViewport()) {
    listCollapsibleBody.classList.toggle("is-collapsed", !mobileListExpanded);
    listDropdownChevron.classList.toggle("is-open", mobileListExpanded);
  } else {
    listCollapsibleBody.classList.remove("is-collapsed");
  }

  if (currentView === "countries") {
    const items = deriveStatesFromPlaces(list, "visited");
    listTitleEl.textContent = `Stati visitati (${items.length})`;
    listTitleEl.style.color = "#c2410c";

    items.forEach((p) => {
      const li = document.createElement("li");
      li.className = "place-item";

      const info = document.createElement("div");
      info.className = "place-info";
      const code = p.countryCode || guessCountryCodeFromName(p.name);
      const flagUrl = getFlagUrl(code);
      const titleRow = document.createElement("div");
      titleRow.className = "state-row-title";
      if (flagUrl) {
        const img = document.createElement("img");
        img.src = flagUrl;
        img.alt = p.name;
        img.className = "country-flag";
        titleRow.appendChild(img);
      }
      const span = document.createElement("span");
      span.className = `state-name-orange ${activeCalloutPlaceId === p.id ? "is-selected" : ""}`;
      span.textContent = p.name;
      titleRow.appendChild(span);
      info.appendChild(titleRow);

      info.addEventListener("click", () => focusPlace(p));
      li.appendChild(info);
      placesListEl.appendChild(li);
    });
    return;
  }

  const isWishlist = currentView === "wishlist";
  const items = list.filter((p) => (isWishlist ? p.status === "wishlist" : p.status !== "wishlist"));
  listTitleEl.textContent = isWishlist ? `Wishlist (${items.length})` : `Città e comuni (${items.length})`;
  listTitleEl.style.color = isWishlist ? "#047857" : "#be185d";

  const grouped = new Map();
  items.forEach((p) => {
    const key = p.countryName || "Altro";
    if (!grouped.has(key)) grouped.set(key, { items: [], code: p.countryCode || "" });
    const entry = grouped.get(key);
    entry.items.push(p);
    if (!entry.code && p.countryCode) entry.code = p.countryCode;
  });

  grouped.forEach((groupData, countryLabel) => {
    const groupItems = groupData.items;
    const code = groupData.code || guessCountryCodeFromName(countryLabel);
    const flagUrl = getFlagUrl(code);

    const wrap = document.createElement("li");
    wrap.className = "country-group";

    const isOpen = expandedGroups.has(countryLabel);
    const header = document.createElement("button");
    header.type = "button";
    header.className = `country-group-header ${isWishlist ? "theme-wishlist" : "theme-cities"}`;

    const left = document.createElement("span");
    left.className = "country-header-left";
    const chev = document.createElement("span");
    chev.className = "country-chevron";
    chev.textContent = isOpen ? "▾" : "▸";
    left.appendChild(chev);

    const titleWrap = document.createElement("span");
    titleWrap.className = "state-group-heading-row";
    if (flagUrl) {
      const fImg = document.createElement("img");
      fImg.src = flagUrl;
      fImg.alt = countryLabel;
      fImg.className = "country-flag";
      titleWrap.appendChild(fImg);
    }
    const lbl = document.createElement("span");
    lbl.className = "country-name-label";
    lbl.textContent = countryLabel;
    titleWrap.appendChild(lbl);
    left.appendChild(titleWrap);

    const badge = document.createElement("span");
    badge.className = "country-count-badge";
    badge.textContent = String(groupItems.length);

    header.appendChild(left);
    header.appendChild(badge);

    const subList = document.createElement("ul");
    subList.className = `country-group-items ${isOpen ? "" : "hidden"}`;

    header.addEventListener("click", () => {
      if (expandedGroups.has(countryLabel)) {
        expandedGroups.delete(countryLabel);
        subList.classList.add("hidden");
        chev.textContent = "▸";
      } else {
        expandedGroups.add(countryLabel);
        subList.classList.remove("hidden");
        chev.textContent = "▾";
      }
    });

    groupItems.forEach((p) => {
      const li = document.createElement("li");
      li.className = "place-item";

      const info = document.createElement("div");
      info.className = "place-info";
      info.innerHTML = `<span>${escapeHtml(p.name)}</span>`;
      info.addEventListener("click", () => focusPlace(p));
      li.appendChild(info);

      subList.appendChild(li);
    });

    wrap.appendChild(header);
    wrap.appendChild(subList);
    placesListEl.appendChild(wrap);
  });
}

function focusPlace(p) {
  if (typeof p.lat === "number" && typeof p.lon === "number") {
    placeClickMarkerOnly(p.lat, p.lon);
    map.setView([p.lat, p.lon], p.type === "stato" ? 4 : 9);
  }
  openPlaceCallout(p);
}

// --- Segnaposto nero al clic sulla mappa con riconoscimento luogo in base allo zoom ---
function placeClickMarkerOnly(lat, lon) {
  if (clickMarker) {
    map.removeLayer(clickMarker);
    clickMarker = null;
  }
  const zoom = map.getZoom();
  const size = zoom >= 12 ? 9 : zoom >= 7 ? 8 : 7;
  const icon = L.divIcon({
    className: "click-black-pin",
    html: `<div style="width:${size}px;height:${size}px;border-radius:50%;background:#18181b;box-shadow:0 0 0 2px rgba(255,255,255,0.9);"></div>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2]
  });
  clickMarker = L.marker([lat, lon], { icon, zIndexOffset: 300 }).addTo(map);
  return clickMarker;
}

function getNominatimZoomForMapZoom(mapZoom) {
  if (mapZoom <= 5) return 3;
  if (mapZoom <= 8) return 8;
  if (mapZoom <= 12) return 10;
  return 16;
}

async function identifyClickedLocation(lat, lon, mapZoom) {
  if (clickReverseAbort) clickReverseAbort.abort();
  clickReverseAbort = new AbortController();
  const nomZoom = getNominatimZoomForMapZoom(mapZoom);

  try {
    const url = `https://nominatim.openstreetmap.org/reverse?format=json&addressdetails=1&zoom=${nomZoom}&accept-language=it&lat=${lat}&lon=${lon}`;
    const res = await fetch(url, { signal: clickReverseAbort.signal });
    const data = await res.json();
    const addr = data?.address || {};
    const country = addr.country || "";
    const countryCode = (addr.country_code || "").toUpperCase();

    let title = "";
    let subtitle = "";
    let isStateLevel = false;

    if (mapZoom <= 5) {
      title = country || data?.name || "Oceano / Area non definita";
      isStateLevel = Boolean(country);
    } else if (mapZoom <= 8) {
      const area = addr.city || addr.town || addr.county || addr.state || "";
      title = area || country || "Area non definita";
      subtitle = area && country && area !== country ? country : "";
    } else if (mapZoom <= 12) {
      const locality = addr.city || addr.town || addr.village || addr.municipality || addr.county || "";
      title = locality || country || "Luogo";
      subtitle = locality && country ? country : "";
    } else {
      const fine = addr.suburb || addr.neighbourhood || addr.road || addr.village || addr.town || addr.city || "";
      const city = addr.city || addr.town || addr.village || "";
      title = fine || city || country || "Punto selezionato";
      subtitle = [city && city !== title ? city : "", country].filter(Boolean).join(" · ");
    }

    return { title, subtitle, country, countryCode, isStateLevel };
  } catch {
    return null;
  }
}

map.on("click", async (e) => {
  if (currentView !== "cities" && currentView !== "countries" && currentView !== "wishlist") return;
  const lat = Number(e.latlng.lat.toFixed(5));
  const lon = Number(e.latlng.lng.toFixed(5));
  const zoom = map.getZoom();

  placeClickMarkerOnly(lat, lon);
  const info = await identifyClickedLocation(lat, lon, zoom);
  if (!info || !info.title || !clickMarker) return;

  const isState = info.isStateLevel || currentView === "countries";
  const matchedSaved = places.find(
    (p) =>
      p.name.trim().toLowerCase() === info.title.trim().toLowerCase() &&
      (!info.countryCode || !p.countryCode || p.countryCode === info.countryCode)
  );

  if (matchedSaved) {
    openPlaceCallout(matchedSaved);
    return;
  }

  const draftUnpersisted = {
    id: `temp_${Date.now()}`,
    isUnsavedPin: true,
    name: info.title,
    lat,
    lon,
    countryCode: info.countryCode || "",
    countryName: info.country || info.title,
    status: currentView === "wishlist" ? "wishlist" : "visited",
    type: isState ? "stato" : "comune",
    date: "",
    notes: "",
    photos: [],
    privacy: {
      datePrivate: Boolean(myProfile.contentLocks?.periodPrivate),
      notePrivate: Boolean(myProfile.contentLocks?.notesPrivate),
      photosPrivate: Boolean(myProfile.contentLocks?.photosPrivate)
    }
  };

  openPlaceCallout(draftUnpersisted);
});

// --- Mappa, Pin & Confini Stati ---
function renderMapMarkers() {
  markersLayer.clearLayers();
  if (currentView === "countries") return;

  const list = getEffectivePlaces();
  const isWishlistView = currentView === "wishlist";
  const visibleItems = list.filter((p) => {
    if (typeof p.lat !== "number" || typeof p.lon !== "number") return false;
    return isWishlistView ? p.status === "wishlist" : p.status !== "wishlist";
  });

  visibleItems.forEach((p) => {
    const color = isWishlistView ? "#10b981" : "#e11d8a";
    const icon = L.divIcon({
      className: "custom-pin",
      html: `<div style="width:14px;height:14px;border-radius:50%;background:${color};border:2.5px solid #ffffff;box-shadow:0 2px 6px rgba(0,0,0,0.35);"></div>`,
      iconSize: [14, 14],
      iconAnchor: [7, 7]
    });

    const marker = L.marker([p.lat, p.lon], { icon }).addTo(markersLayer);
    marker.on("click", (ev) => {
      L.DomEvent.stopPropagation(ev);
      placeClickMarkerOnly(p.lat, p.lon);
      openPlaceCallout(p);
    });
  });
}

async function ensureCountriesGeoJson() {
  if (countriesGeoData) return countriesGeoData;
  try {
    const res = await fetch("https://cdn.jsdelivr.net/npm/world-atlas@2/countries-50m.json");
    const topo = await res.json();
    const objKey = topo.objects?.countries ? "countries" : Object.keys(topo.objects || {})[0];
    if (objKey) {
      countriesGeoData = decodeTopoJson(topo, objKey);
    }
  } catch {
    countriesGeoData = null;
  }
  return countriesGeoData;
}

const NUMERIC_TO_ISO2 = {
  "004": "AF", "008": "AL", "012": "DZ", "020": "AD", "024": "AO", "032": "AR",
  "036": "AU", "040": "AT", "056": "BE", "068": "BO", "070": "BA", "076": "BR",
  "100": "BG", "124": "CA", "152": "CL", "156": "CN", "170": "CO", "188": "CR",
  "191": "HR", "192": "CU", "196": "CY", "203": "CZ", "208": "DK", "214": "DO",
  "218": "EC", "818": "EG", "233": "EE", "246": "FI", "250": "FR", "276": "DE",
  "288": "GH", "300": "GR", "320": "GT", "340": "HN", "348": "HU", "352": "IS",
  "356": "IN", "360": "ID", "364": "IR", "368": "IQ", "372": "IE", "376": "IL",
  "380": "IT", "388": "JM", "392": "JP", "400": "JO", "404": "KE", "408": "KP",
  "410": "KR", "414": "KW", "428": "LV", "438": "LI", "440": "LT", "442": "LU",
  "450": "MG", "458": "MY", "484": "MX", "492": "MC", "498": "MD", "504": "MA",
  "528": "NL", "554": "NZ", "566": "NG", "578": "NO", "586": "PK", "591": "PA",
  "604": "PE", "608": "PH", "616": "PL", "620": "PT", "634": "QA", "642": "RO",
  "643": "RU", "682": "SA", "688": "RS", "702": "SG", "703": "SK", "705": "SI",
  "710": "ZA", "724": "ES", "752": "SE", "756": "CH", "764": "TH", "788": "TN",
  "792": "TR", "804": "UA", "784": "AE", "826": "GB", "840": "US", "858": "UY",
  "862": "VE", "704": "VN", "336": "VA"
};

const NAME_ALIASES = {
  "italia": ["italy", "italia"],
  "stati uniti": ["united states of america", "united states", "usa"],
  "regno unito": ["united kingdom", "great britain"],
  "spagna": ["spain"],
  "francia": ["france"],
  "germania": ["germany"],
  "portogallo": ["portugal"],
  "svizzera": ["switzerland"],
  "austria": ["austria"],
  "grecia": ["greece"],
  "giappone": ["japan"],
  "cina": ["china"],
  "brasile": ["brazil"],
  "argentina": ["argentina"],
  "marocco": ["morocco"],
  "egitto": ["egypt"],
  "madagascar": ["madagascar"]
};

function matchGeoFeatureToState(feature, targetStates) {
  const fName = (feature.properties?.name || "").trim().toLowerCase();
  const rawId = String(feature.id || "").trim().padStart(3, "0");
  const mappedIso2 = NUMERIC_TO_ISO2[rawId] || "";

  return targetStates.find((s) => {
    const sName = (s.name || "").trim().toLowerCase();
    const sCode2 = (s.countryCode || "").trim().toUpperCase();

    if (sCode2 && mappedIso2 && sCode2 === mappedIso2) return true;
    if (sName && fName === sName) return true;

    const aliases = NAME_ALIASES[sName];
    if (aliases && aliases.includes(fName)) return true;

    return false;
  });
}

async function renderCountriesLayer() {
  const token = ++countriesRenderToken;
  const activeViewAtStart = currentView;

  if (countriesGeoLayer) {
    map.removeLayer(countriesGeoLayer);
    countriesGeoLayer = null;
  }
  markersLayer.clearLayers();

  if (activeViewAtStart === "cities") {
    renderMapMarkers();
    return;
  }

  if (activeViewAtStart !== "countries" && activeViewAtStart !== "wishlist") {
    return;
  }

  const isWishlist = activeViewAtStart === "wishlist";
  if (isWishlist) {
    renderMapMarkers();
  }

  const geo = await ensureCountriesGeoJson();
  if (token !== countriesRenderToken || currentView !== activeViewAtStart) {
    return;
  }

  const list = getEffectivePlaces();
  const targetStates = deriveStatesFromPlaces(list, isWishlist ? "wishlist" : "visited");

  if (geo) {
    const nextGeoLayer = L.geoJSON(geo, {
      interactive: !isWishlist,
      style: (feature) => {
        const match = matchGeoFeatureToState(feature, targetStates);
        if (!match) {
          return {
            color: "transparent",
            weight: 0,
            opacity: 0,
            fillColor: "#ffffff",
            fillOpacity: 0
          };
        }
        const isSelected = !isWishlist && match.id === activeCalloutPlaceId;
        if (isWishlist) {
          return {
            color: "#10b981",
            weight: 1.3,
            fillColor: "#34d399",
            fillOpacity: 0.36
          };
        }
        return {
          color: isSelected ? "#ea580c" : "#f97316",
          weight: isSelected ? 1.8 : 1.2,
          fillColor: "#fdba74",
          fillOpacity: isSelected ? 0.48 : 0.38
        };
      },
      onEachFeature: (feature, layer) => {
        if (isWishlist) return;
        const match = matchGeoFeatureToState(feature, targetStates);
        if (match) {
          layer.on("click", (ev) => {
            L.DomEvent.stopPropagation(ev);
            if (typeof match.lat === "number" && typeof match.lon === "number") {
              placeClickMarkerOnly(match.lat, match.lon);
            }
            openPlaceCallout(match);
          });
        }
      }
    });

    if (token !== countriesRenderToken || currentView !== activeViewAtStart) {
      return;
    }

    countriesGeoLayer = nextGeoLayer.addTo(map);
  }

  if (!isWishlist) {
    targetStates
      .filter((s) => ["VA", "MC", "SM", "LI", "AD", "MT", "SG"].includes(s.countryCode) && typeof s.lat === "number" && typeof s.lon === "number")
      .forEach((s) => {
        const icon = L.divIcon({
          className: "custom-pin",
          html: `<div style="width:13px;height:13px;border-radius:50%;background:#f97316;border:2px solid #ffffff;box-shadow:0 2px 6px rgba(0,0,0,0.35);"></div>`,
          iconSize: [13, 13],
          iconAnchor: [6.5, 6.5]
        });
        const marker = L.marker([s.lat, s.lon], { icon }).addTo(markersLayer);
        marker.on("click", (ev) => {
          L.DomEvent.stopPropagation(ev);
          placeClickMarkerOnly(s.lat, s.lon);
          openPlaceCallout(s);
        });
      });
  }
}

// --- Callout & Pagina Dettaglio Luogo ---
async function setPlaceStatusOrRemove(draftPlace, nextAction) {
  if (!currentUser || isViewingOtherUser() || !draftPlace) return;

  if (nextAction === "remove") {
    const nextPlaces = places.filter((p) => p.id !== draftPlace.id);
    await savePlacesArrayToFirestore(nextPlaces);
    clearSelection();
    closeDetailPage();
    showToast(`${draftPlace.name} rimosso`);
    return;
  }

  const targetStatus = nextAction === "wishlist" ? "wishlist" : "visited";
  const existingInPlaces = places.some((p) => p.id === draftPlace.id);

  let nextPlaces;
  let savedPlaceObj;

  if (existsInPlaces) {
    nextPlaces = places.map((p) => {
      if (p.id !== draftPlace.id) return p;
      const updated = {
        ...p,
        status: targetStatus,
        date: draftPlace.date ?? p.date ?? "",
        notes: draftPlace.notes ?? p.notes ?? "",
        photos: Array.isArray(draftPlace.photos) ? draftPlace.photos : p.photos,
        privacy: draftPlace.privacy || p.privacy
      };
      savedPlaceObj = updated;
      return updated;
    });
  } else {
    savedPlaceObj = normalizePlaceItem({
      ...draftPlace,
      id: String(Date.now()),
      status: targetStatus,
      createdAt: Date.now()
    });
    nextPlaces = [...places, savedPlaceObj];
  }

  await savePlacesArrayToFirestore(nextPlaces);
  closeDetailPage();

  if (savedPlaceObj) {
    openPlaceCallout(savedPlaceObj);
  } else {
    clearSelection();
  }

  showToast(
    targetStatus === "wishlist"
      ? `${draftPlace.name} aggiunto alla Wishlist`
      : `${draftPlace.name} aggiunto ai Visitati`
  );
}

function openPlaceCallout(place) {
  const other = isViewingOtherUser();
  const isUnsavedPin = Boolean(place.isUnsavedPin) && !other;

  activeCalloutPlaceId = place.id;
  activeDraftPlace = {
    ...place,
    date: place.date || "",
    notes: place.notes || "",
    photos: Array.isArray(place.photos) ? [...place.photos] : [],
    privacy: {
      datePrivate: Boolean(place.privacy?.datePrivate),
      notePrivate: Boolean(place.privacy?.notePrivate),
      photosPrivate: Boolean(place.privacy?.photosPrivate)
    }
  };

  renderSidebarList();
  if (currentView === "countries") renderCountriesLayer();

  const canShowDate = !other || !activeDraftPlace.privacy.datePrivate;
  const canShowNote = !other || !activeDraftPlace.privacy.notePrivate;
  const canShowPhotos = !other || !activeDraftPlace.privacy.photosPrivate;

  selectionCallout.innerHTML = "";

  const header = document.createElement("div");
  header.className = "callout-header";
  const titleEl = document.createElement("div");
  titleEl.className = "callout-title";
  titleEl.textContent = place.name;
  const closeBtn = document.createElement("button");
  closeBtn.type = "button";
  closeBtn.className = "callout-close";
  closeBtn.textContent = "✕";
  closeBtn.addEventListener("click", clearSelection);
  header.appendChild(titleEl);
  header.appendChild(closeBtn);
  selectionCallout.appendChild(header);

  const subRow = document.createElement("div");
  subRow.className = "callout-sub-row";
  const badge = document.createElement("span");
  badge.className = "callout-badge";
  if (isUnsavedPin) {
    badge.textContent = "Luogo sulla mappa";
  } else {
    badge.textContent = place.status === "wishlist" ? "Wishlist" : (place.type === "stato" ? "Stato visitato" : "Città visitata");
  }
  subRow.appendChild(badge);
  if (place.countryName) {
    const sub = document.createElement("span");
    sub.className = "callout-sub";
    sub.textContent = place.countryName;
    subRow.appendChild(sub);
  }
  selectionCallout.appendChild(subRow);

  if (isMobileViewport()) {
    const dotsRow = document.createElement("div");
    dotsRow.className = "callout-mobile-dots-row";
    const dotsBtn = document.createElement("button");
    dotsBtn.type = "button";
    dotsBtn.className = "callout-dots-btn";
    dotsBtn.textContent = "•••";
    dotsBtn.title = "Dettagli";
    dotsBtn.addEventListener("click", () => openDetailPage(activeDraftPlace));
    dotsRow.appendChild(dotsBtn);
    selectionCallout.appendChild(dotsRow);
    selectionCallout.classList.remove("hidden");
    return;
  }

  const desktopFields = document.createElement("div");
  desktopFields.className = "callout-desktop-fields";

  if (!other && isUnsavedPin) {
    const statusRow = document.createElement("div");
    statusRow.className = "callout-status-actions";

    const visBtn = document.createElement("button");
    visBtn.type = "button";
    visBtn.className = "callout-mini-btn";
    visBtn.textContent = "+ Aggiungi ai visitati";
    visBtn.addEventListener("click", () => setPlaceStatusOrRemove(activeDraftPlace, "visited"));

    const wishBtn = document.createElement("button");
    wishBtn.type = "button";
    wishBtn.className = "callout-mini-btn";
    wishBtn.textContent = "+ Aggiungi alla wishlist";
    wishBtn.addEventListener("click", () => setPlaceStatusOrRemove(activeDraftPlace, "wishlist"));

    statusRow.appendChild(visBtn);
    statusRow.appendChild(wishBtn);
    desktopFields.appendChild(statusRow);
  } else if (!other) {
    const dateHdr = document.createElement("div");
    dateHdr.className = "privacy-field-header";
    dateHdr.innerHTML = `<span class="callout-label">Periodo</span>`;
    const dateLock = document.createElement("button");
    dateLock.type = "button";
    dateLock.className = "lock-toggle-btn";
    renderLockButton(dateLock, activeDraftPlace.privacy.datePrivate);
    dateLock.addEventListener("click", () => {
      activeDraftPlace.privacy.datePrivate = !activeDraftPlace.privacy.datePrivate;
      renderLockButton(dateLock, activeDraftPlace.privacy.datePrivate);
    });
    dateHdr.appendChild(dateLock);
    const dateInp = document.createElement("input");
    dateInp.type = "text";
    dateInp.className = "callout-input";
    dateInp.value = activeDraftPlace.date;
    dateInp.placeholder = "Es. Estate 2025...";
    dateInp.addEventListener("input", () => { activeDraftPlace.date = dateInp.value; });

    const noteHdr = document.createElement("div");
    noteHdr.className = "privacy-field-header";
    noteHdr.innerHTML = `<span class="callout-label">Nota</span>`;
    const noteLock = document.createElement("button");
    noteLock.type = "button";
    noteLock.className = "lock-toggle-btn";
    renderLockButton(noteLock, activeDraftPlace.privacy.notePrivate);
    noteLock.addEventListener("click", () => {
      activeDraftPlace.privacy.notePrivate = !activeDraftPlace.privacy.notePrivate;
      renderLockButton(noteLock, activeDraftPlace.privacy.notePrivate);
    });
    noteHdr.appendChild(noteLock);
    const noteArea = document.createElement("textarea");
    noteArea.className = "callout-textarea";
    noteArea.rows = 2;
    noteArea.value = activeDraftPlace.notes;
    noteArea.placeholder = "Scrivi una nota...";
    noteArea.addEventListener("input", () => { activeDraftPlace.notes = noteArea.value; });

    desktopFields.appendChild(dateHdr);
    desktopFields.appendChild(dateInp);
    desktopFields.appendChild(noteHdr);
    desktopFields.appendChild(noteArea);

    const statusRow = document.createElement("div");
    statusRow.className = "callout-status-actions";

    const visBtn = document.createElement("button");
    visBtn.type = "button";
    visBtn.className = "callout-mini-btn";
    visBtn.textContent = place.status !== "wishlist" ? "✓ Visitato" : "+ Visitati";
    visBtn.addEventListener("click", () => setPlaceStatusOrRemove(activeDraftPlace, "visited"));

    const wishBtn = document.createElement("button");
    wishBtn.type = "button";
    wishBtn.className = "callout-mini-btn";
    wishBtn.textContent = place.status === "wishlist" ? "✓ Wishlist" : "+ Wishlist";
    wishBtn.addEventListener("click", () => setPlaceStatusOrRemove(activeDraftPlace, "wishlist"));

    const remBtn = document.createElement("button");
    remBtn.type = "button";
    remBtn.className = "callout-mini-btn is-danger";
    remBtn.textContent = "Rimuovi";
    remBtn.addEventListener("click", () => setPlaceStatusOrRemove(activeDraftPlace, "remove"));

    statusRow.appendChild(visBtn);
    statusRow.appendChild(wishBtn);
    statusRow.appendChild(remBtn);
    desktopFields.appendChild(statusRow);

    const actions = document.createElement("div");
    actions.className = "callout-actions";

    const detailBtn = document.createElement("button");
    detailBtn.type = "button";
    detailBtn.className = "plain-action-btn";
    detailBtn.textContent = "Foto e dettagli";
    detailBtn.addEventListener("click", () => openDetailPage(activeDraftPlace));

    const saveBtn = document.createElement("button");
    saveBtn.type = "button";
    saveBtn.className = `callout-save ${place.status === "wishlist" ? "" : "is-pink"}`;
    saveBtn.textContent = "Salva";
    saveBtn.addEventListener("click", async () => {
      await persistPlaceChanges(activeDraftPlace);
      showToast("Modifiche salvate");
    });

    actions.appendChild(detailBtn);
    actions.appendChild(saveBtn);
    desktopFields.appendChild(actions);
  } else {
    if (canShowDate && activeDraftPlace.date) {
      desktopFields.innerHTML += `<span class="callout-label">Periodo</span><div class="callout-readonly-text">${escapeHtml(activeDraftPlace.date)}</div>`;
    }
    if (canShowNote && activeDraftPlace.notes) {
      desktopFields.innerHTML += `<span class="callout-label">Nota</span><div class="callout-readonly-text">${escapeHtml(activeDraftPlace.notes)}</div>`;
    }
    if (canShowPhotos && activeDraftPlace.photos.length > 0) {
      const grid = document.createElement("div");
      grid.className = "place-photos-grid";
      activeDraftPlace.photos.forEach((src) => {
        const thumb = document.createElement("div");
        thumb.className = "place-photo-thumb";
        const img = document.createElement("img");
        img.src = src;
        img.alt = place.name;
        img.addEventListener("click", () => openLightbox(src));
        thumb.appendChild(img);
        grid.appendChild(thumb);
      });
      desktopFields.appendChild(grid);
    }

    const actions = document.createElement("div");
    actions.className = "callout-actions";
    const copyVisBtn = document.createElement("button");
    copyVisBtn.type = "button";
    copyVisBtn.className = "callout-save is-pink";
    copyVisBtn.textContent = "+ Visitati";
    copyVisBtn.addEventListener("click", () => copyPlaceToMyAccount(activeDraftPlace, "visited"));

    const copyWishBtn = document.createElement("button");
    copyWishBtn.type = "button";
    copyWishBtn.className = "callout-save";
    copyWishBtn.textContent = "+ Wishlist";
    copyWishBtn.addEventListener("click", () => copyPlaceToMyAccount(activeDraftPlace, "wishlist"));

    actions.appendChild(copyVisBtn);
    actions.appendChild(copyWishBtn);
    desktopFields.appendChild(actions);
  }

  selectionCallout.appendChild(desktopFields);
  selectionCallout.classList.remove("hidden");
}

function clearSelection() {
  activeCalloutPlaceId = null;
  activeDraftPlace = null;
  selectionCallout.classList.add("hidden");
  selectionCallout.innerHTML = "";
  renderSidebarList();
  if (currentView === "countries") renderCountriesLayer();
}

function openDetailPage(place) {
  const other = isViewingOtherUser();
  const isUnsavedPin = Boolean(place.isUnsavedPin) && !other;

  activeDetailPlaceId = place.id;
  activeDetailDraft = {
    ...place,
    date: place.date || "",
    notes: place.notes || "",
    photos: Array.isArray(place.photos) ? [...place.photos] : [],
    privacy: {
      datePrivate: Boolean(place.privacy?.datePrivate),
      notePrivate: Boolean(place.privacy?.notePrivate),
      photosPrivate: Boolean(place.privacy?.photosPrivate)
    }
  };

  detailPageTitle.textContent = place.name;
  detailPageSubtitle.textContent = place.countryName || (place.type === "stato" ? "Stato" : "Città / Comune");

  detailDateInput.value = activeDetailDraft.date;
  detailNoteInput.value = activeDetailDraft.notes;
  renderLockButton(detailDateLockBtn, activeDetailDraft.privacy.datePrivate);
  renderLockButton(detailNoteLockBtn, activeDetailDraft.privacy.notePrivate);
  renderLockButton(detailPhotosLockBtn, activeDetailDraft.privacy.photosPrivate);

  const dateFieldRow = detailDateInput.closest(".detail-field-row") || detailDateInput.parentElement;
  const noteFieldRow = detailNoteInput.closest(".detail-field-row") || detailNoteInput.parentElement;
  const photosFieldRow = detailPhotosGrid.closest(".detail-field-row") || detailPhotosGrid.parentElement;

  if (dateFieldRow) dateFieldRow.classList.toggle("hidden", isUnsavedPin);
  if (noteFieldRow) noteFieldRow.classList.toggle("hidden", isUnsavedPin);
  if (photosFieldRow) photosFieldRow.classList.toggle("hidden", isUnsavedPin);

  detailDateInput.readOnly = other;
  detailNoteInput.readOnly = other;
  detailDateLockBtn.disabled = other;
  detailNoteLockBtn.disabled = other;
  detailPhotosLockBtn.disabled = other;
  detailPhotoUploadLabel.classList.toggle("hidden", other || isUnsavedPin);
  detailOwnerActions.classList.toggle("hidden", other || isUnsavedPin);
  detailFriendActions.classList.toggle("hidden", !other);

  let ownerStatusBar = document.getElementById("detail-owner-status-bar");
  if (!ownerStatusBar) {
    ownerStatusBar = document.createElement("div");
    ownerStatusBar.id = "detail-owner-status-bar";
    ownerStatusBar.className = "callout-status-actions";
    detailOwnerActions.parentNode.insertBefore(ownerStatusBar, detailOwnerActions);
  }
  ownerStatusBar.innerHTML = "";
  ownerStatusBar.classList.toggle("hidden", other);

  if (!other && isUnsavedPin) {
    const visBtn = document.createElement("button");
    visBtn.type = "button";
    visBtn.className = "callout-mini-btn";
    visBtn.textContent = "+ Aggiungi ai visitati";
    visBtn.addEventListener("click", () => setPlaceStatusOrRemove(activeDetailDraft, "visited"));

    const wishBtn = document.createElement("button");
    wishBtn.type = "button";
    wishBtn.className = "callout-mini-btn";
    wishBtn.textContent = "+ Aggiungi alla wishlist";
    wishBtn.addEventListener("click", () => setPlaceStatusOrRemove(activeDetailDraft, "wishlist"));

    ownerStatusBar.appendChild(visBtn);
    ownerStatusBar.appendChild(wishBtn);
  } else if (!other) {
    const visBtn = document.createElement("button");
    visBtn.type = "button";
    visBtn.className = "callout-mini-btn";
    visBtn.textContent = activeDetailDraft.status !== "wishlist" ? "✓ Visitato" : "+ Visitati";
    visBtn.addEventListener("click", () => {
      activeDetailDraft.date = detailDateInput.value.trim();
      activeDetailDraft.notes = detailNoteInput.value.trim();
      setPlaceStatusOrRemove(activeDetailDraft, "visited");
    });

    const wishBtn = document.createElement("button");
    wishBtn.type = "button";
    wishBtn.className = "callout-mini-btn";
    wishBtn.textContent = activeDetailDraft.status === "wishlist" ? "✓ Wishlist" : "+ Wishlist";
    wishBtn.addEventListener("click", () => {
      activeDetailDraft.date = detailDateInput.value.trim();
      activeDetailDraft.notes = detailNoteInput.value.trim();
      setPlaceStatusOrRemove(activeDetailDraft, "wishlist");
    });

    const remBtn = document.createElement("button");
    remBtn.type = "button";
    remBtn.className = "callout-mini-btn is-danger";
    remBtn.textContent = "Rimuovi";
    remBtn.addEventListener("click", () => setPlaceStatusOrRemove(activeDetailDraft, "remove"));

    ownerStatusBar.appendChild(visBtn);
    ownerStatusBar.appendChild(wishBtn);
    ownerStatusBar.appendChild(remBtn);
  }

  renderDetailPhotos();
  placeDetailPage.classList.remove("hidden");
}

function closeDetailPage() {
  placeDetailPage.classList.add("hidden");
  activeDetailPlaceId = null;
  activeDetailDraft = null;
}

btnDetailBack.addEventListener("click", closeDetailPage);
btnDetailCancel.addEventListener("click", closeDetailPage);

detailDateLockBtn.addEventListener("click", () => {
  if (!activeDetailDraft || isViewingOtherUser()) return;
  activeDetailDraft.privacy.datePrivate = !activeDetailDraft.privacy.datePrivate;
  renderLockButton(detailDateLockBtn, activeDetailDraft.privacy.datePrivate);
});

detailNoteLockBtn.addEventListener("click", () => {
  if (!activeDetailDraft || isViewingOtherUser()) return;
  activeDetailDraft.privacy.notePrivate = !activeDetailDraft.privacy.notePrivate;
  renderLockButton(detailNoteLockBtn, activeDetailDraft.privacy.notePrivate);
});

detailPhotosLockBtn.addEventListener("click", () => {
  if (!activeDetailDraft || isViewingOtherUser()) return;
  activeDetailDraft.privacy.photosPrivate = !activeDetailDraft.privacy.photosPrivate;
  renderLockButton(detailPhotosLockBtn, activeDetailDraft.privacy.photosPrivate);
});

detailPhotoInput.addEventListener("change", async (e) => {
  if (!activeDetailDraft || isViewingOtherUser()) return;
  const files = Array.from(e.target.files || []);
  for (const file of files) {
    const compressed = await compressImageFile(file);
    if (compressed) {
      activeDetailDraft.photos.push(compressed);
    }
  }
  detailPhotoInput.value = "";
  renderDetailPhotos();
});

function renderDetailPhotos() {
  if (!activeDetailDraft) return;
  const other = isViewingOtherUser();
  detailPhotosGrid.innerHTML = "";
  const canSeePhotos = !other || !activeDetailDraft.privacy.photosPrivate;
  if (!canSeePhotos) return;

  activeDetailDraft.photos.forEach((src, idx) => {
    const box = document.createElement("div");
    box.className = "place-photo-thumb";
    const img = document.createElement("img");
    img.src = src;
    img.alt = activeDetailDraft.name;
    img.addEventListener("click", () => openLightbox(src));
    box.appendChild(img);

    if (!other) {
      const rem = document.createElement("button");
      rem.type = "button";
      rem.className = "place-photo-remove";
      rem.textContent = "✕";
      rem.addEventListener("click", (e) => {
        e.stopPropagation();
        activeDetailDraft.photos.splice(idx, 1);
        renderDetailPhotos();
      });
      box.appendChild(rem);
    }

    detailPhotosGrid.appendChild(box);
  });
}

detailPageForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!activeDetailDraft || isViewingOtherUser() || activeDetailDraft.isUnsavedPin) return;
  activeDetailDraft.date = detailDateInput.value.trim();
  activeDetailDraft.notes = detailNoteInput.value.trim();
  await persistPlaceChanges(activeDetailDraft);
  closeDetailPage();
  showToast("Dettagli salvati");
});

btnDetailCopyVisited.addEventListener("click", async () => {
  if (!activeDetailDraft) return;
  await copyPlaceToMyAccount(activeDetailDraft, "visited");
  closeDetailPage();
});

btnDetailCopyWishlist.addEventListener("click", async () => {
  if (!activeDetailDraft) return;
  await copyPlaceToMyAccount(activeDetailDraft, "wishlist");
  closeDetailPage();
});

async function persistPlaceChanges(draft) {
  if (!currentUser || !draft?.id) return;
  const nextPlaces = places.map((pl) => {
    if (pl.id !== draft.id) return pl;
    const hadContent = Boolean(pl.notes || (Array.isArray(pl.photos) && pl.photos.length > 0));
    const hasContentNow = Boolean(draft.notes || (Array.isArray(draft.photos) && draft.photos.length > 0));
    const changedContent =
      (pl.date || "") !== (draft.date || "") ||
      (pl.notes || "") !== (draft.notes || "") ||
      JSON.stringify(pl.photos || []) !== JSON.stringify(draft.photos || []);

    return {
      ...pl,
      date: draft.date || "",
      notes: draft.notes || "",
      photos: Array.isArray(draft.photos) ? draft.photos : [],
      createdAt: (!hadContent && hasContentNow) ? Date.now() : (pl.createdAt || Date.now()),
      editedAt: (hadContent && changedContent) ? Date.now() : (pl.editedAt || 0),
      privacy: {
        datePrivate: Boolean(draft.privacy?.datePrivate),
        notePrivate: Boolean(draft.privacy?.notePrivate),
        photosPrivate: Boolean(draft.privacy?.photosPrivate)
      }
    };
  });
  await savePlacesArrayToFirestore(nextPlaces);
}

async function copyPlaceToMyAccount(sourcePlace, targetStatus) {
  if (!currentUser) return;
  const locks = myProfile.contentLocks || { notesPrivate: false, periodPrivate: false, photosPrivate: false };
  const newItem = normalizePlaceItem({
    id: String(Date.now()),
    name: sourcePlace.name,
    lat: sourcePlace.lat,
    lon: sourcePlace.lon,
    countryCode: sourcePlace.countryCode || "",
    countryName: sourcePlace.countryName || "",
    status: targetStatus,
    type: sourcePlace.type || "comune",
    date: "",
    notes: "",
    photos: [],
    privacy: {
      datePrivate: locks.periodPrivate,
      notePrivate: locks.notesPrivate,
      photosPrivate: locks.photosPrivate
    },
    createdAt: Date.now()
  });
  await savePlacesArrayToFirestore([...places, newItem]);
  showToast(targetStatus === "wishlist" ? `Aggiunto alla Wishlist: ${sourcePlace.name}` : `Aggiunto ai Visitati: ${sourcePlace.name}`);
}

function compressImageFile(file) {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        const maxSide = 900;
        let { width, height } = img;
        if (width > maxSide || height > maxSide) {
          if (width > height) {
            height = Math.round((height * maxSide) / width);
            width = maxSide;
          } else {
            width = Math.round((width * maxSide) / height);
            height = maxSide;
          }
        }
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL("image/jpeg", 0.78));
      };
      img.src = String(ev.target?.result || "");
    };
    reader.readAsDataURL(file);
  });
}

// --- Lightbox ---
function openLightbox(src) {
  lightboxImg.src = src;
  photoLightbox.classList.remove("hidden");
}

btnCloseLightbox.addEventListener("click", () => {
  photoLightbox.classList.add("hidden");
  lightboxImg.src = "";
});

photoLightbox.addEventListener("click", (e) => {
  if (e.target === photoLightbox) {
    photoLightbox.classList.add("hidden");
    lightboxImg.src = "";
  }
});

// --- Esporta / Importa JSON ---
function exportPlacesJson() {
  closeMenus();
  const payload = {
    exportedAt: new Date().toISOString(),
    places
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "saudar-viaggi.json";
  a.click();
  URL.revokeObjectURL(url);
  showToast("Esportazione JSON completata");
}

async function importPlacesJsonFile(file) {
  if (!file || !currentUser || isViewingOtherUser()) return;
  try {
    const text = await file.text();
    const parsed = JSON.parse(text);
    const arr = Array.isArray(parsed) ? parsed : (Array.isArray(parsed.places) ? parsed.places : []);
    const imported = arr
      .filter((item) => item && item.name)
      .map((item, idx) => normalizePlaceItem(item, idx));
    await savePlacesArrayToFirestore([...places, ...imported]);
    showToast("Importazione JSON completata");
  } catch {
    showToast("File JSON non valido");
  }
}

btnExportDesktop?.addEventListener("click", exportPlacesJson);
btnExportMobile?.addEventListener("click", exportPlacesJson);
btnImportDesktop?.addEventListener("change", (e) => {
  const f = e.target.files?.[0];
  if (f) importPlacesJsonFile(f);
  e.target.value = "";
  closeMenus();
});
btnImportMobile?.addEventListener("click", () => {
  fileImportMobile.click();
});
fileImportMobile?.addEventListener("change", (e) => {
  const f = e.target.files?.[0];
  if (f) importPlacesJsonFile(f);
  e.target.value = "";
  closeMenus();
});

// --- Ridimensionamento Sidebar su PC ---
let isResizingSidebar = false;
sidebarResizer?.addEventListener("mousedown", (e) => {
  if (isMobileViewport()) return;
  isResizingSidebar = true;
  sidebarResizer.classList.add("is-resizing");
  document.body.style.cursor = "col-resize";
  e.preventDefault();
});

document.addEventListener("mousemove", (e) => {
  if (!isResizingSidebar) return;
  const clamped = Math.max(220, Math.min(520, e.clientX));
  sidebar.style.width = `${clamped}px`;
  sidebarResizer.style.left = `${clamped - 3}px`;
});

document.addEventListener("mouseup", () => {
  if (!isResizingSidebar) return;
  isResizingSidebar = false;
  sidebarResizer.classList.remove("is-resizing");
  document.body.style.cursor = "";
  map.invalidateSize();
});

window.addEventListener("resize", () => {
  renderSidebarList();
  if (currentView === "cities" || currentView === "countries" || currentView === "wishlist") {
    map.invalidateSize();
  }
});

// --- Utility ---
function getFlagUrl(code) {
  if (!code || code.length !== 2) return "";
  return `https://flagcdn.com/w20/${code.toLowerCase()}.png`;
}

function escapeHtml(str) {
  return String(str || "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function refreshAll() {
  renderStats();
  renderSidebarList();
  renderCountriesLayer();
  renderProfilePage();
}

updateAuthUI();