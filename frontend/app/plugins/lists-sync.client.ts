import { useWishlistStore } from '~/stores/wishlist'
import { useCompareStore } from '~/stores/compare'
import type { UserListLine } from '~/composables/useUserLists'
import { parseEntries, rebaseEdits } from '~/utils/rebase-edits'

/**
 * Restores favourites and comparison from localStorage and, for a signed-in
 * account, keeps the stored copies in step — the same machine as the cart
 * (`utils/server-mirror.ts`). Lists are sets, so there is nothing to reconcile
 * beyond membership.
 */
export default defineNuxtPlugin(() => {
  const wishlist = useWishlistStore()
  const compare = useCompareStore()
  const { mergeLocal, replace, fetchStored } = useUserLists()

  const toEntry = (line: UserListLine) => ({
    productId: line.productId,
    slug: line.slug,
    name: line.name,
    image: line.image,
    price: line.price,
    oldPrice: line.oldPrice,
    currency: line.currency,
  })

  const ids = (items: Array<{ productId: string }>) => items.map(item => item.productId).join(',')

  mirrorToAccount({
    name: 'lists',
    fetch: fetchStored,
    reset() {
      wishlist.clear()
      compare.clear()
    },
    load() {
      wishlist.load()
      compare.load()
    },
    // Membership only: a price refresh is not a change to the list.
    key: () => [ids(wishlist.items), ids(compare.items)].join('|'),
    payload: () => ({
      wishlist: wishlist.items.map(item => item.productId),
      compare: compare.items.map(item => item.productId),
    }),
    merge: mergeLocal,
    replace,
    rebase(base, stored) {
      const [baseWishlist = '', baseCompare = ''] = base.split('|')
      const rebased = (from: string, local: string, server: string) =>
        [...rebaseEdits(parseEntries(from), parseEntries(local), parseEntries(server)).keys()]
      return {
        wishlist: rebased(baseWishlist, ids(wishlist.items), ids(stored.wishlist)),
        compare: rebased(baseCompare, ids(compare.items), ids(stored.compare)),
      }
    },
    apply(lists) {
      wishlist.applyServerList(lists.wishlist.map(toEntry))
      compare.applyServerList(
        lists.compare.map(line => ({
          ...toEntry(line),
          categorySlug: line.categorySlug,
          categoryName: line.categoryName,
        }))
      )
    },
  })
})
