class CartDrawer extends HTMLElement {
  connectedCallback() {
    this.dialog = this.querySelector('.cart-drawer__dialog');
    if (!this.dialog) return;

    document.addEventListener('click', (event) => {
      const trigger = event.target.closest('[data-cart-trigger]');
      if (trigger && window.themeSettings?.cartType === 'drawer') {
        event.preventDefault();
        this.open();
      }
    });

    this.addEventListener('click', (event) => {
      if (event.target.closest('[data-cart-drawer-close]') || event.target === this.dialog) {
        this.close();
        return;
      }

      const qtyBtn = event.target.closest('[data-qty-change]');
      if (qtyBtn) {
        const line = Number(qtyBtn.dataset.line);
        const delta = Number(qtyBtn.dataset.qtyChange);
        const input = this.querySelector(`input[data-line="${line}"]`);
        const nextQty = Math.max(0, (Number(input?.value) || 0) + delta);
        this.updateLine(line, nextQty);
        return;
      }

      const removeBtn = event.target.closest('[data-cart-remove]');
      if (removeBtn) {
        const line = Number(removeBtn.dataset.line);
        this.updateLine(line, 0);
      }
    });

    this.addEventListener('change', (event) => {
      const qtyInput = event.target.closest('input.quantity-input__field[data-line]');
      if (qtyInput) {
        this.updateLine(Number(qtyInput.dataset.line), Math.max(0, Number(qtyInput.value) || 0));
      }
    });
  }

  open() {
    if (this.dialog && !this.dialog.open) {
      this.dialog.showModal();
    }
  }

  close() {
    if (this.dialog && this.dialog.open) {
      this.dialog.close();
    }
  }

  async updateLine(line, quantity) {
    const changeUrl = `${window.themeRoutes?.cart_change_url || '/cart/change'}.js`;
    const response = await fetch(changeUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ line, quantity }),
    });
    if (response.ok) {
      await this.refresh();
    }
  }

  async refresh() {
    const html = await fetch(window.themeRoutes?.root_url || '/', { headers: { Accept: 'text/html' } }).then((r) => r.text());
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const newBody = doc.getElementById('CartDrawerBody');
    const curBody = document.getElementById('CartDrawerBody');
    if (newBody && curBody) {
      curBody.innerHTML = newBody.innerHTML;
    }
    const newBubble = doc.querySelector('[data-cart-count]');
    const curBubble = document.querySelector('[data-cart-count]');
    if (newBubble && curBubble) {
      curBubble.innerHTML = newBubble.innerHTML;
    }
  }
}

class ProductForm extends HTMLElement {
  connectedCallback() {
    this.form = this.querySelector('[data-product-form]');
    if (!this.form) return;

    this.form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const submitBtn = this.form.querySelector('[type="submit"]');
      const errorBox = this.form.querySelector('[data-form-error]');
      if (errorBox) {
        errorBox.hidden = true;
        errorBox.textContent = '';
      }
      if (submitBtn) submitBtn.disabled = true;

      try {
        const addUrl = `${window.themeRoutes?.cart_add_url || '/cart/add'}.js`;
        const response = await fetch(addUrl, {
          method: 'POST',
          headers: { Accept: 'application/json' },
          body: new FormData(this.form),
        });
        const data = await response.json();

        if (!response.ok) {
          if (errorBox) {
            errorBox.textContent = data.description || data.message || 'Could not add item to cart.';
            errorBox.hidden = false;
          }
          return;
        }

        const drawer = document.querySelector('cart-drawer');
        if (window.themeSettings?.cartType === 'drawer' && drawer) {
          await drawer.refresh();
          drawer.open();
        } else {
          window.location.href = window.themeRoutes?.cart_url || '/cart';
        }
      } finally {
        if (submitBtn) submitBtn.disabled = false;
      }
    });
  }
}

class ProductInfo extends HTMLElement {
  connectedCallback() {
    this.sectionId = this.dataset.section;
    this.productUrl = this.dataset.url;
    this.variantSelects = this.querySelector('variant-selects');
    const variantsScript = this.querySelector('[data-product-variants]');
    this.variants = variantsScript ? JSON.parse(variantsScript.textContent) : [];

    this.addEventListener('click', (event) => {
      const thumb = event.target.closest('.main-product__thumb');
      if (thumb) {
        const mainImg = this.querySelector('[data-main-media] img');
        if (mainImg && thumb.dataset.mediaSrc) {
          mainImg.src = thumb.dataset.mediaSrc;
          mainImg.removeAttribute('srcset');
          if (thumb.dataset.mediaAlt) mainImg.alt = thumb.dataset.mediaAlt;
        }
        this.querySelectorAll('.main-product__thumb').forEach((btn) => btn.classList.remove('is-active'));
        thumb.classList.add('is-active');
        return;
      }

      const qtyBtn = event.target.closest('[data-product-qty]');
      if (qtyBtn) {
        const input = this.querySelector(`#Quantity-${this.sectionId}`);
        if (input) {
          input.value = Math.max(1, (Number(input.value) || 1) + Number(qtyBtn.dataset.productQty));
        }
      }
    });

    if (this.variantSelects) {
      this.variantSelects.addEventListener('change', () => this.onVariantChange());
    }
  }

  getSelectedOptions() {
    const fieldsets = Array.from(this.querySelectorAll('.variant-fieldset'));
    return fieldsets.map((fieldset) => {
      const checked = fieldset.querySelector('input[type="radio"]:checked');
      return checked ? checked.value : null;
    });
  }

  async onVariantChange() {
    const selectedOptions = this.getSelectedOptions();
    const matched = this.variants.find((variant) =>
      variant.options.every((opt, index) => opt === selectedOptions[index])
    );

    const idInput = this.querySelector('[data-variant-id]');
    const addBtn = this.querySelector('[data-add-to-cart]');
    const addText = this.querySelector('[data-add-to-cart-text]');

    if (!matched) {
      if (addBtn) addBtn.disabled = true;
      return;
    }

    if (idInput) idInput.value = matched.id;
    if (addBtn) addBtn.disabled = !matched.available;
    if (addText) addText.textContent = matched.available ? 'Add to cart' : 'Sold out';

    window.history.replaceState({}, '', `${this.productUrl}?variant=${matched.id}`);

    const html = await fetch(`${this.productUrl}?variant=${matched.id}&section_id=${this.sectionId}`).then((r) => r.text());
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const newPrice = doc.getElementById(`price-${this.sectionId}`);
    const curPrice = document.getElementById(`price-${this.sectionId}`);
    if (newPrice && curPrice) {
      curPrice.innerHTML = newPrice.innerHTML;
    }
    const newMedia = doc.querySelector('[data-main-media]');
    const curMedia = this.querySelector('[data-main-media]');
    if (newMedia && curMedia) {
      curMedia.innerHTML = newMedia.innerHTML;
    }
  }
}

if (!customElements.get('cart-drawer')) customElements.define('cart-drawer', CartDrawer);
if (!customElements.get('product-form')) customElements.define('product-form', ProductForm);
if (!customElements.get('product-info')) customElements.define('product-info', ProductInfo);

document.addEventListener('click', (event) => {
  const toggle = event.target.closest('[data-toggle-recover]');
  if (!toggle) return;
  event.preventDefault();
  const showRecover = toggle.dataset.toggleRecover === 'true';
  const recoverEl = document.getElementById('recover');
  const loginEl = document.getElementById('login');
  if (recoverEl && loginEl) {
    recoverEl.hidden = !showRecover;
    loginEl.hidden = showRecover;
  }
});
