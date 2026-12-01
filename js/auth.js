/**
 * CitizenConnect — Authentication & Role-Based Session Management
 * Handles login, registration, session persistence, role verification, and header syncing.
 * Security: Verifies roles strictly from server-authenticated session/database without trusting client storage.
 */

const Auth = {
  currentUser: null,
  currentProfile: null,

  /**
   * Get current authenticated session from Supabase
   */
  async getSession() {
    const supabase = getSupabase();
    if (!supabase) return null;

    try {
      const { data: { session }, error } = await supabase.auth.getSession();
      if (error || !session) {
        this.currentUser = null;
        this.currentProfile = null;
        return null;
      }
      this.currentUser = session.user;
      await this.loadProfile(session.user.id);
      return session;
    } catch (err) {
      console.error("Session retrieval error:", err);
      return null;
    }
  },

  /**
   * Load user profile directly from Supabase 'profiles' table
   */
  async loadProfile(userId) {
    const supabase = getSupabase();
    if (!supabase || !userId) return null;

    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', userId)
        .maybeSingle();

      if (error) {
        console.warn("Could not load profile:", error.message);
      }

      if (data) {
        this.currentProfile = data;
      } else {
        // Fallback default citizen profile while trigger settles
        this.currentProfile = {
          id: userId,
          full_name: this.currentUser?.user_metadata?.full_name || this.currentUser?.email?.split('@')[0] || 'Citizen',
          email: this.currentUser?.email,
          role: 'citizen'
        };
      }
      return this.currentProfile;
    } catch (err) {
      console.error("Profile load exception:", err);
      return null;
    }
  },

  /**
   * Sign in with email and password
   */
  async signIn(email, password) {
    const supabase = getSupabase();
    if (!supabase) throw new Error("Supabase client is not available.");

    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password: password
    });

    if (error) throw error;
    
    this.currentUser = data.user;
    await this.loadProfile(data.user.id);
    return data;
  },

  /**
   * Sign up new citizen account
   * Note: The database trigger (handle_new_user) always enforces the 'citizen' role.
   */
  async signUp(fullName, email, password, phone = '') {
    const supabase = getSupabase();
    if (!supabase) throw new Error("Supabase client is not available.");

    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password: password,
      options: {
        data: {
          full_name: fullName.trim(),
          phone: phone.trim()
        }
      }
    });

    if (error) throw error;

    if (data.user) {
      this.currentUser = data.user;
      await this.loadProfile(data.user.id);
    }

    return data;
  },

  /**
   * Terminate session and redirect safely
   */
  async signOut(redirectUrl = 'login.html') {
    const supabase = getSupabase();
    try {
      if (supabase) {
        await supabase.auth.signOut();
      }
    } catch (err) {
      console.warn("Signout error:", err);
    } finally {
      this.currentUser = null;
      this.currentProfile = null;
      localStorage.removeItem('userRole');
      localStorage.removeItem('userName');
      sessionStorage.clear();
      if (redirectUrl) {
        window.location.href = redirectUrl;
      }
    }
  },

  /**
   * Check if current user is a verified system administrator
   * Evaluated strictly against verified database profile role.
   */
  isAdmin() {
    return this.currentProfile?.role === 'admin';
  },

  /**
   * Check if current user is an authority officer or administrator
   */
  isAuthority() {
    return this.currentProfile?.role === 'authority' || this.currentProfile?.role === 'admin';
  },

  /**
   * Route protection guard
   */
  async requireAuth(allowedRoles = null, redirectUrl = 'login.html') {
    const session = await this.getSession();
    if (!session || !this.currentUser) {
      Utils.showToast("Please log in to continue.", "warning");
      const currentPath = encodeURIComponent(window.location.pathname + window.location.search);
      setTimeout(() => {
        window.location.href = `${redirectUrl}?returnUrl=${currentPath}`;
      }, 500);
      return false;
    }

    if (allowedRoles && Array.isArray(allowedRoles)) {
      const userRole = this.currentProfile?.role || 'citizen';
      if (!allowedRoles.includes(userRole)) {
        Utils.showToast("Access restricted: Authorized credentials required.", "error");
        setTimeout(() => {
          window.location.href = "dashboard.html";
        }, 1000);
        return false;
      }
    }

    return true;
  },

  /**
   * Setup dynamic header navigation for logged-in vs logged-out state
   */
  renderHeaderNav() {
    const navActions = document.getElementById('navActions');
    if (!navActions) return;

    if (this.currentUser) {
      const name = this.currentProfile?.full_name || this.currentUser.email.split('@')[0];
      const initials = name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
      const isStaff = this.isAuthority();

      navActions.innerHTML = `
        <div class="user-dropdown-container" style="display: flex; align-items: center; gap: 0.75rem;">
          <a href="${isStaff ? 'admin-dashboard.html' : 'dashboard.html'}" class="btn btn-outline-primary btn-sm">
            <i class="fas ${isStaff ? 'fa-shield-halved' : 'fa-columns'}"></i>
            <span>${isStaff ? 'Authority Console' : 'My Dashboard'}</span>
          </a>
          <a href="profile.html" class="user-avatar-btn" title="View Profile" style="
            width: 38px; height: 38px; border-radius: 50%; background: var(--primary); color: #fff;
            display: flex; align-items: center; justify-content: center; font-weight: 700; font-size: 0.85rem; text-decoration: none;">
            ${initials}
          </a>
          <button id="headerLogoutBtn" class="btn btn-outline btn-sm" title="Sign Out">
            <i class="fas fa-sign-out-alt"></i>
          </button>
        </div>
      `;

      document.getElementById('headerLogoutBtn')?.addEventListener('click', () => {
        Auth.signOut('login.html');
      });
    } else {
      navActions.innerHTML = `
        <a href="login.html" class="btn btn-outline btn-sm">Sign In</a>
        <a href="login.html?mode=signup" class="btn btn-primary btn-sm">Report Issue</a>
      `;
    }
  }
};

window.Auth = Auth;

// Auto-run header render on load
document.addEventListener('DOMContentLoaded', async () => {
  await Auth.getSession();
  Auth.renderHeaderNav();
});
