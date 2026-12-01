if (typeof document !== 'undefined' && typeof fifuImageVars !== 'undefined' && fifuImageVars.fifu_error_url) {
    document.addEventListener('error', function (event) {
        var image = event.target;
        if (!image || image.tagName !== 'IMG' || !image.hasAttribute('data-fifu-managed-image') || image.getAttribute('data-fifu-error-replaced') === '1') {
            return;
        }

        image.setAttribute('data-fifu-error-replaced', '1');
        image.removeAttribute('srcset');
        image.removeAttribute('sizes');
        image.removeAttribute('data-srcset');
        image.removeAttribute('data-sizes');
        image.src = fifuImageVars.fifu_error_url;
    }, true);
}

jQuery(document).ready(function ($) {
    if (fifuImageVars.fifu_block) {
        jQuery('body').on('contextmenu', 'img', function (e) {
            return false;
        });
    }

    // woocommerce lightbox/zoom
    disableClick($);
    disableLink($);
    fifuLinkFeaturedImages(fifuImageVars);

    // zoomImg
    setTimeout(function () {
        jQuery('img.zoomImg').css('z-index', '');
        // Check if the zoomImg is missing an alt attribute and if its preceding sibling is an image
        if (!jQuery('img.zoomImg').attr('alt')) {
            const $zoomImg = jQuery('img.zoomImg');
            const $precedingImg = $zoomImg.prev('img');
            if ($precedingImg.length > 0) {
                $zoomImg.attr('alt', $precedingImg.attr('alt'));
            }
        }
    }, 1000);

    jQuery('img[height=1]').each(function (index) {
        if (jQuery(this).attr('width') != 1)
            jQuery(this).css('position', 'relative');
    });
});

function fifuLinkFeaturedImages(vars) {
    if (!vars.fifu_redirection || vars.fifu_is_front_page) return;

    // Some themes output a thumbnail URL directly, bypassing the WordPress thumbnail filter.
    function imageKey(value, local) {
        if (!value) return '';
        try {
            const url = new URL(value, document.baseURI);
            const path = local ? url.pathname.replace(/-\d+x\d+(?=\.[^./]+$)/, '') : url.pathname;
            return url.host + path + (local ? '' : url.search);
        } catch {
            return '';
        }
    }

    const local = !vars.fifu_main_image_url;
    const featured = imageKey(vars.fifu_main_image_url || vars.fifu_local_image_url, local);
    for (const image of document.images) {
        let target = image.getAttribute('data-fifu-forwarding-url');
        if (!target && vars.fifu_forwarding_url && featured) {
            const matches = [image.currentSrc, image.getAttribute('src')].some(src => imageKey(src, local) === featured);
            if (matches) target = vars.fifu_forwarding_url;
        }
        if (!target) continue;

        let href;
        try {
            href = new URL(target, document.baseURI);
        } catch {
            continue;
        }
        if (href.protocol !== 'https:' && href.protocol !== 'http:') continue;

        let link = image.closest('a');
        if (link && (link.textContent.trim() || link.querySelectorAll('img').length > 1)) {
            // The theme links the entire card. Keep its title and other images pointing to the post.
            image.dataset.fifuForwardingUrl = href.href;
            image.setAttribute('role', 'link');
            image.tabIndex = 0;
            image.addEventListener('click', fifuOpenFeaturedImageLink);
            image.addEventListener('keydown', fifuOpenFeaturedImageLink);
            continue;
        }
        if (!link) {
            link = document.createElement('a');
            const content = image.closest('picture') || image;
            content.before(link);
            link.appendChild(content);
        }
        link.href = href.href;
        link.target = '_blank';
        link.relList.add('noopener');
    }
}

function fifuOpenFeaturedImageLink(event) {
    if (event.type === 'keydown' && event.key !== 'Enter') return;
    event.preventDefault();
    event.stopPropagation();
    window.open(event.currentTarget.dataset.fifuForwardingUrl, '_blank', 'noopener');
}

function isValidImgClass(className) {
    // bimber
    return !className || !className.includes('avatar');
}

function disableClick($) {
    if (!fifuImageVars.fifu_woo_lbox_enabled) {
        let firstParentClass = '';
        let parentClass = '';
        jQuery('.woocommerce-product-gallery__wrapper').find('div.woocommerce-product-gallery__image').each(function (index) {
            parentClass = jQuery(this).parent().attr('class').split(' ')[0];
            if (!firstParentClass)
                firstParentClass = parentClass;

            if (parentClass != firstParentClass)
                return false;

            jQuery(this).children().click(function () {
                return false;
            });
            jQuery(this).children().children().css("cursor", "default");
        });
    }
}

function disableLink($) {
    if (!fifuImageVars.fifu_woo_lbox_enabled) {
        let firstParentClass = '';
        let parentClass = '';
        jQuery('.woocommerce-product-gallery__wrapper').find('div.woocommerce-product-gallery__image').each(function (index) {
            parentClass = jQuery(this).parent().attr('class').split(' ')[0];
            if (!firstParentClass)
                firstParentClass = parentClass;

            if (parentClass != firstParentClass)
                return false;

            jQuery(this).children().attr("href", "");
        });
    }
}

jQuery(document).click(function ($) {
    fifu_fix_gallery_height();
})

function fifu_fix_gallery_height() {
    if (fifuImageVars.fifu_is_flatsome_active) {
        let mainImage = jQuery('.woocommerce-product-gallery__wrapper div.flickity-viewport').find('img')[0];
        if (mainImage)
            jQuery('.woocommerce-product-gallery__wrapper div.flickity-viewport').css('height', mainImage.clientHeight + 'px');
    }
}

function fifu_no_protocol(url) {
    return url.replace(/^https?:\/\//, '');
}
