// Scope motion to deliberate navigation. Keep anchor restoration, dialogs
// and checkout controls independent of the page's scroll animation.
export function scrollToSection(element,animate=true){
 const smooth=animate && !matchMedia('(prefers-reduced-motion: reduce)').matches;
 element?.scrollIntoView({block:'start',behavior:smooth?'smooth':'instant'});
}
