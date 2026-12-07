// Chat follows new messages only when the operator is already near the bottom.
export function isChatNearBottom(view:{scrollHeight:number;clientHeight:number;scrollTop:number},threshold=64):boolean {
  return view.scrollHeight-view.clientHeight-view.scrollTop<=threshold;
}
