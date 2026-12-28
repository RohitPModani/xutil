/**
 * Files dropped on the home page, on their way to the tool picked for them.
 * They wait in this tab's memory for the page to open: nothing is stored or sent.
 */
let bound: { slug: string; files: File[] } | null = null;

export const carry = (slug: string, files: File[]) => {
  bound = { slug, files: [...files] };
};

/** Hands over the files meant for the open tool, or the next one of them. Each is given out once. */
export const takeCarried = (all: boolean) => (bound && window.location.pathname.endsWith(`/${bound.slug}`) ? bound.files.splice(0, all ? Infinity : 1) : []);
