/**
 * CARTORA — INVITATION & SHARING SERVICE
 * Phase 3: Cryptographic Invitation Tokens, Dynamic URL Generation & QR Code Sharing
 */

(function (window) {
  'use strict';

  class CartoraInvitationService {
    /**
     * Generate dynamic deployment origin share URL
     */
    getShareUrl(paramKey, value) {
      const origin = window.location.origin;
      // Resolve path to join.html dynamically
      const pathname = window.location.pathname;
      const basePath = pathname.substring(0, pathname.lastIndexOf('/') + 1);
      return `${origin}${basePath}join.html?${paramKey}=${encodeURIComponent(value)}`;
    }

    /**
     * Create a new room invitation with expiration and usage limits
     */
    async createInvitation(roomCode, { expiresHours = 168, maxUses = null, recipientEmail = null } = {}) {
      if (window.CartoraRepository && window.CartoraAuth?.getMode?.() === 'supabase') {
        return await window.CartoraRepository.createRoomInvitation(roomCode, {
          expiresHours,
          maxUses,
          recipientEmail
        });
      }

      // Demo mode fallback
      const token = 'inv_' + Math.random().toString(36).substring(2, 10) + Math.random().toString(36).substring(2, 10);
      const expiresAt = new Date(Date.now() + expiresHours * 3600 * 1000).toISOString();
      const mockInvite = {
        id: 'invite-' + Date.now(),
        room_code: roomCode,
        invite_token: token,
        expires_at: expiresAt,
        max_uses: maxUses,
        uses_count: 0,
        is_revoked: false
      };

      const key = 'cartora_demo_invites_' + roomCode;
      const existing = JSON.parse(localStorage.getItem(key) || '[]');
      existing.unshift(mockInvite);
      localStorage.setItem(key, JSON.stringify(existing));

      return {
        success: true,
        invite_token: token,
        expires_at: expiresAt,
        max_uses: maxUses
      };
    }

    /**
     * Revoke an active invitation
     */
    async revokeInvitation(invitationId) {
      if (window.CartoraRepository) {
        return await window.CartoraRepository.revokeRoomInvitation(invitationId);
      }
      return { success: true, message: 'Invitation revoked in Demo Mode' };
    }

    /**
     * Open the interactive Share & Invite Modal
     */
    async openShareModal(room) {
      if (!room) return;

      const roomCode = room.code;
      const roomName = room.name || 'Shared Cart';

      // Generate initial invite link
      let inviteToken = null;
      try {
        const inv = await this.createInvitation(roomCode, { expiresHours: 168 });
        inviteToken = inv.invite_token;
      } catch (e) {
        console.warn('[CartoraInvite] Could not generate invite token:', e);
      }

      const inviteUrl = inviteToken 
        ? this.getShareUrl('invite', inviteToken)
        : this.getShareUrl('code', roomCode);

      const codeUrl = this.getShareUrl('code', roomCode);

      let modalEl = document.getElementById('roomShareModal');
      if (!modalEl) {
        modalEl = document.createElement('div');
        modalEl.id = 'roomShareModal';
        modalEl.className = 'modal fade';
        modalEl.tabIndex = -1;
        modalEl.setAttribute('aria-labelledby', 'roomShareModalLabel');
        modalEl.setAttribute('aria-hidden', 'true');

        modalEl.innerHTML = `
          <div class="modal-dialog modal-dialog-centered">
            <div class="modal-content border-0 shadow-lg" style="background-color: var(--card-bg); color: var(--text-primary); border-radius: 1rem;">
              <div class="modal-header border-bottom" style="border-color: var(--border-color) !important;">
                <div class="d-flex align-items-center gap-2">
                  <div class="p-2 rounded-3" style="background-color: rgba(37, 99, 235, 0.1); color: var(--primary);">
                    <i data-lucide="share-2" class="w-5 h-5"></i>
                  </div>
                  <div>
                    <h5 class="modal-title fw-bold mb-0" id="roomShareModalLabel">Invite Members to Room</h5>
                    <small class="text-secondary" style="font-size: 0.75rem;">Collaborative Shopping Invitation</small>
                  </div>
                </div>
                <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button>
              </div>

              <div class="modal-body p-4">
                <!-- Room Identity Pill -->
                <div class="p-3 mb-4 rounded-3 border d-flex justify-content-between align-items-center" style="background-color: var(--bg-secondary); border-color: var(--border-color) !important;">
                  <div>
                    <span class="fw-bold d-block" id="shareModalRoomName">Room Name</span>
                    <span class="text-secondary small">Room Code: <strong id="shareModalRoomCode" class="text-primary" style="font-family: monospace;">CART-XXXX</strong></span>
                  </div>
                  <button type="button" class="btn-cartora btn-outline-cartora btn-sm-cartora" id="btnCopyRoomCodeModal">
                    <i data-lucide="copy" class="w-4 h-4"></i> Copy Code
                  </button>
                </div>

                <!-- Share Tabs: Link vs QR Code -->
                <ul class="nav nav-pills nav-fill mb-3" id="shareTab" role="tablist">
                  <li class="nav-item" role="presentation">
                    <button class="nav-link active fw-semibold" id="link-tab" data-bs-toggle="pill" data-bs-target="#tabShareLink" type="button" role="tab" style="font-size: 0.875rem;">
                      <i data-lucide="link" class="w-4 h-4 me-1"></i> Invitation Link
                    </button>
                  </li>
                  <li class="nav-item" role="presentation">
                    <button class="nav-link fw-semibold" id="qr-tab" data-bs-toggle="pill" data-bs-target="#tabShareQR" type="button" role="tab" style="font-size: 0.875rem;">
                      <i data-lucide="qr-code" class="w-4 h-4 me-1"></i> QR Code
                    </button>
                  </li>
                </ul>

                <div class="tab-content">
                  <!-- Tab 1: Share Link -->
                  <div class="tab-pane fade show active" id="tabShareLink" role="tabpanel">
                    <div class="mb-3">
                      <label class="form-label-cartora">Shareable Invitation URL</label>
                      <div class="input-group">
                        <input type="text" class="form-control-cartora" id="shareInviteUrlInput" readonly style="background-color: var(--bg-secondary); font-size: 0.8125rem;">
                        <button class="btn btn-primary" type="button" id="btnCopyInviteUrl">
                          <i data-lucide="copy" class="w-4 h-4"></i> Copy
                        </button>
                      </div>
                      <small class="text-secondary d-block mt-1" style="font-size: 0.75rem;">
                        Anyone with this link can join directly or submit a join request based on room settings.
                      </small>
                    </div>

                    <div class="d-grid gap-2 mt-4">
                      <button type="button" class="btn-cartora btn-primary-cartora" id="btnNativeShare">
                        <i data-lucide="share" class="w-4 h-4"></i> Share via App / Messaging
                      </button>
                    </div>
                  </div>

                  <!-- Tab 2: QR Code -->
                  <div class="tab-pane fade" id="tabShareQR" role="tabpanel">
                    <div class="text-center py-3">
                      <div id="qrCodeContainer" class="d-inline-flex justify-content-center mb-3"></div>
                      <p class="text-secondary small mb-3">
                        Scan with your smartphone camera to immediately open and join this Cartora room.
                      </p>
                      <button type="button" class="btn-cartora btn-outline-cartora btn-sm-cartora" id="btnDownloadQR">
                        <i data-lucide="download" class="w-4 h-4"></i> Download QR Image
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              <div class="modal-footer border-top py-2 px-4" style="border-color: var(--border-color) !important; background-color: var(--bg-secondary);">
                <small class="text-secondary" style="font-size: 0.75rem;">
                  <i data-lucide="shield-check" class="w-3 h-3 text-success me-1"></i>
                  Invitations are cryptographically validated to prevent unauthorized enumeration.
                </small>
              </div>
            </div>
          </div>
        `;

        document.body.appendChild(modalEl);

        // Bind copy link
        modalEl.querySelector('#btnCopyInviteUrl').addEventListener('click', () => {
          const url = modalEl.querySelector('#shareInviteUrlInput').value;
          Utils.copyToClipboard(url, 'Invitation link copied to clipboard!');
        });

        // Bind copy code
        modalEl.querySelector('#btnCopyRoomCodeModal').addEventListener('click', () => {
          const code = modalEl.querySelector('#shareModalRoomCode').textContent;
          Utils.copyToClipboard(code, `Room code ${code} copied!`);
        });

        // Bind Native Share
        modalEl.querySelector('#btnNativeShare').addEventListener('click', async () => {
          const url = modalEl.querySelector('#shareInviteUrlInput').value;
          const code = modalEl.querySelector('#shareModalRoomCode').textContent;
          const title = modalEl.querySelector('#shareModalRoomName').textContent;
          if (navigator.share) {
            try {
              await navigator.share({
                title: `Join my Cartora room: ${title}`,
                text: `Join our collaborative shopping cart on Cartora! Room Code: ${code}`,
                url: url
              });
            } catch (err) {
              if (err.name !== 'AbortError') {
                Utils.copyToClipboard(url, 'Link copied to clipboard!');
              }
            }
          } else {
            Utils.copyToClipboard(url, 'Web share unsupported on this browser. Link copied to clipboard!');
          }
        });
      }

      // Populate data
      modalEl.querySelector('#shareModalRoomName').textContent = roomName;
      modalEl.querySelector('#shareModalRoomCode').textContent = roomCode;
      modalEl.querySelector('#shareInviteUrlInput').value = inviteUrl;

      // Render QR Code
      const qrContainer = modalEl.querySelector('#qrCodeContainer');
      qrContainer.innerHTML = window.CartoraQR.generateSVG(inviteUrl, 180);

      if (window.lucide) window.lucide.createIcons();

      const bsModal = new bootstrap.Modal(modalEl);
      bsModal.show();
    }
  }

  window.CartoraInvitationService = new CartoraInvitationService();
})(window);
