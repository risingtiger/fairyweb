// Port of FairyWings/Game/Pool/PictureGallery.swift
// SKELETON: signatures only

// A page of the reading pool's pictures over the game, for checking the art and the moves
// (`?pictures`, `?picturesPage=n`): 12 phrases a page, each its picture with its first two near
// misses beside it, smaller. Without a page it turns over every 6 seconds; it logs each page's
// phrases once.

import type * as Quads from '../../engine/render/quads'
import { notPorted } from '../notPorted'
import type * as SkySightArt from './skySightArt'

export const columns = 3
export const rows = 4

export function perPage(): number {
  return notPorted('PictureGallery.perPage')
}

export function pages(): number {
  return notPorted('PictureGallery.pages')
}

/** Draws the page (`page` null: turning over every 6 s of `t`) in its own screen view. */
export function draw(_r: Quads.Quads, _t: number, _page: number | null, _art: SkySightArt.SkySightArt | null): void {
  return notPorted('PictureGallery.draw')
}
