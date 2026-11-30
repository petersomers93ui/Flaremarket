import os, subprocess, concurrent.futures
def sql(q):
    return subprocess.run(["psql","-X","-v","ON_ERROR_STOP=1","-Atc",q],capture_output=True,text=True)
def ok(q):
    r=sql(q)
    assert r.returncode==0,r.stderr
    return r.stdout.strip()
def race(queries):
    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
        return list(pool.map(sql,queries))
a="00000000-0000-0000-0000-000000000001"
g="00000000-0000-0000-0000-000000000002"
v="00000000-0000-0000-0000-000000000003"
ok(f"""INSERT INTO education.accounts VALUES('{a}',true,1000);
INSERT INTO education.guardian_verifications VALUES('{v}','{g}','{a}','test','event',true,true,true,now()-interval '1 day',now()+interval '1 day',NULL);
INSERT INTO education.consent VALUES('{a}',now(),now()+interval '1 day',NULL,'{v}');""")
for i in range(1,11):
    item=f"10000000-0000-0000-0000-{i:012d}"
    op=f"20000000-0000-0000-0000-{i:012d}"
    h="0x"+f"{i:064x}"
    block="0x"+"a"*64
    before=int(ok(f"SELECT xp FROM education.accounts WHERE id='{a}'"))
    ok(f"""INSERT INTO education.collectibles(id,owner_id,tier) VALUES('{item}','{a}','education-1');
    INSERT INTO education.nft_mint_outbox(operation_id,collectible_id,token_id,chain_id,recipient,tier) VALUES('{op}','{item}',{i},16,'0x1111111111111111111111111111111111111111',1);""")
    reserve=f"SELECT education.reserve_mint('{op}','{a}',25)"
    assert all(r.returncode==0 for r in race([reserve]*8))
    assert int(ok(f"SELECT xp FROM education.accounts WHERE id='{a}'"))==before-25
    ok(f"UPDATE education.nft_mint_outbox SET state='submitted',tx_hash='{h}' WHERE operation_id='{op}'")
    refund=f"SELECT education.refund_failed_mint('{op}')"
    confirm=f"SELECT education.confirm_mint('{op}','{h}')"
    assert all(r.returncode!=0 for r in race([refund]*8))
    if i%2:
        assert all(r.returncode==0 for r in race([confirm]*8))
        assert sql(refund).returncode!=0
        expected="settled"
    else:
        ok(f"INSERT INTO education.mint_failure_evidence(operation_id,tx_hash,block_hash,block_number) VALUES('{op}','{h}','{block}',1)")
        results=race([refund,confirm]*4)
        expected=ok(f"SELECT state FROM education.mint_reservations WHERE operation_id='{op}'")
        assert expected in ("settled","refunded")
        assert all(r.returncode==0 for r in race([refund if expected=="refunded" else confirm]*8))
        assert sql(confirm if expected=="refunded" else refund).returncode!=0
    assert ok(f"SELECT state FROM education.mint_reservations WHERE operation_id='{op}'")==expected
    assert int(ok(f"SELECT xp FROM education.accounts WHERE id='{a}'"))==before-(25 if expected=="settled" else 0)
    print(f"Settlement concurrency round {i}: PASS",flush=True)
