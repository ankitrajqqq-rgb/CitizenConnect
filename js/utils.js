/**
 * CitizenConnect — Utility Functions
 * Toast notifications, sanitation, formatting, validators, and privacy redaction.
 */

const Utils = {
  /**
   * Escape HTML to prevent Cross-Site Scripting (XSS)
   */
  escapeHtml(str) {
    if (str === null || str === undefined) return '';
    const div = document.createElement('div');
    div.textContent = String(str);
    return div.innerHTML;
  },

  /**
   * Toast notification display
   */
  showToast(message, type = 'info', duration = 3500) {
    let container = document.getElementById('toastContainer');
    if (!container) {
      container = document.createElement('div');
      container.id = 'toastContainer';
      container.className = 'toast-container';
      document.body.appendChild(container);
    }

    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    
    let iconClass = 'fa-info-circle';
    if (type === 'success') iconClass = 'fa-check-circle';
    if (type === 'error') iconClass = 'fa-exclamation-circle';
    if (type === 'warning') iconClass = 'fa-exclamation-triangle';

    toast.innerHTML = `
      <i class="fas ${iconClass}"></i>
      <span>${Utils.escapeHtml(message)}</span>
    `;

    container.appendChild(toast);

    // Trigger animation
    requestAnimationFrame(() => {
      toast.classList.add('show');
    });

    setTimeout(() => {
      toast.classList.remove('show');
      setTimeout(() => {
        if (toast.parentElement) toast.parentElement.removeChild(toast);
      }, 300);
    }, duration);
  },

  /**
   * Validate Indian PIN code (6 digits, cannot start with 0)
   */
  validateIndianPin(pin) {
    const pinStr = String(pin).trim();
    return /^[1-9][0-9]{5}$/.test(pinStr);
  },

  /**
   * Validate 10-digit Indian Mobile number
   */
  validateIndianPhone(phone) {
    if (!phone) return true; // Optional field
    const phoneStr = String(phone).replace(/[\s\-+]/g, '');
    return /^(?:91)?[6-9]\d{9}$/.test(phoneStr);
  },

  /**
   * Generate human-readable civic complaint reference
   * Format: CC-YYYYMMDD-XXXX (e.g., CC-20261026-B8D2)
   */
  generateReferenceNumber() {
    const date = new Date();
    const yyyy = date.getFullYear();
    const mm = String(date.getMonth() + 1).padStart(2, '0');
    const dd = String(date.getDate()).padStart(2, '0');
    const randomHex = Math.floor(Math.random() * 0xFFFF).toString(16).toUpperCase().padStart(4, '0');
    return `CC-${yyyy}${mm}${dd}-${randomHex}`;
  },

  /**
   * Format date for UI display
   */
  formatDate(dateString, includeTime = false) {
    if (!dateString) return 'N/A';
    const date = new Date(dateString);
    if (isNaN(date.getTime())) return 'Invalid Date';
    
    const options = {
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    };
    if (includeTime) {
      options.hour = '2-digit';
      options.minute = '2-digit';
    }
    return date.toLocaleDateString('en-IN', options);
  },

  /**
   * Format relative time (e.g., "2 hours ago", "Yesterday")
   */
  formatRelativeTime(dateString) {
    if (!dateString) return 'N/A';
    const date = new Date(dateString);
    const now = new Date();
    const seconds = Math.floor((now - date) / 1000);

    if (seconds < 60) return 'Just now';
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes}m ago`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours}h ago`;
    const days = Math.floor(hours / 24);
    if (days < 30) return `${days}d ago`;
    const months = Math.floor(days / 30);
    if (months < 12) return `${months}mo ago`;
    return `${Math.floor(months / 12)}y ago`;
  },

  /**
   * Redact personal names for public display
   * e.g., "Ankit Raj" -> "A. R***"
   */
  redactName(name) {
    if (!name) return 'Anonymous Citizen';
    const parts = name.trim().split(/\s+/);
    if (parts.length === 1) {
      return parts[0].charAt(0) + '***';
    }
    return parts[0].charAt(0) + '. ' + parts[parts.length - 1].charAt(0) + '***';
  },

  /**
   * Redact email address for public display
   * e.g., "citizen@example.com" -> "c***n@example.com"
   */
  redactEmail(email) {
    if (!email) return 'N/A';
    const [user, domain] = email.split('@');
    if (!domain) return '***';
    if (user.length <= 2) return user.charAt(0) + '***@' + domain;
    return user.charAt(0) + '***' + user.charAt(user.length - 1) + '@' + domain;
  },

  /**
   * Redact exact home address to ward/locality and city for privacy
   */
  redactAddress(address, locality, city) {
    if (locality && city) {
      return `${locality}, ${city}`;
    }
    if (!address) return 'Civic Area';
    // Remove specific house numbers or apartment names if comma-separated
    const parts = address.split(',');
    if (parts.length > 2) {
      return parts.slice(-2).join(',').trim();
    }
    return address;
  },

  /**
   * Capitalize words
   */
  capitalize(str) {
    if (!str) return '';
    return str.replace(/\b\w/g, l => l.toUpperCase());
  }
};

window.Utils = Utils;
